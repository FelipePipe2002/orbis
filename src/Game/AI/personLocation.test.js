/*! Orbis — evidence for a person's map pin, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { personLocation } from "./personLocation.js";

// Deliberately permissive. A map can know a capital, animal, surname or a
// city abroad even when the page gives no reason for the player to be there.
const cities = [
  ["York", "England"], ["Leeds", "England"], ["Fox", "England"], ["Rose", "England"],
  ["Paper Trail", "England"], ["San Luis", "England"], ["Rome", "Italy"], ["Florence", "Italy"],
  ["Madrid", "Spain"], ["Sevilla", "Spain"], ["東京", "Japan"], ["大阪", "Japan"],
];
const gazetteer = {
  find(name, { exact, kind }) {
    assert.equal(exact, true);
    assert.equal(kind, "city");
    const index = cities.findIndex(([town]) => town.toLowerCase() === name.toLowerCase());
    if (index >= 0) return { kind: "city", name: cities[index][0], point: [index, 42] };
    return null;
  },
  regionAt: ([lng]) => ({ owner: cities[lng]?.[1] || "England" }),
  samePolity: (a, b) => a.toLowerCase() === b.toLowerCase(),
  worldCities: name => name === "Vale" ? [[18, 35], [6, 42]] : [],
};
const york = { name: "York", country: "England", lng: 0, lat: 42 };
const rome = { name: "Rome", country: "Italy", lng: 6, lat: 42 };
const place = (text, options = {}) => personLocation({
  gazetteer, current: york, country: "England", names: ["Rose Smith"], meetings: ["Paper Trail"], text, ...options,
});

test("names, animals, other travellers and a model's where do not move the pin", () => {
  for (const text of [
    "The Fox watches you. You call Rose, who has a letter from Leeds.",
    "You feed Fox and mention Leeds.",
    "Rose arrives in Leeds. You wait at the gate.",
    "Your friend says you arrive in Leeds.",
    "“You arrive in Leeds,” says Rose. The clock strikes five.",
    "If you arrive in Leeds, send a telegram.",
    "You plan to go to Leeds.", "You never arrive in Leeds.", "You will travel to Leeds.",
    "You arrive in Leeds?", "You arrive at York Street.", "You arrive at Paper Trail.",
    "You arrive at Rose.", "You reach Rose and greet her.", "You arrive in Eldervale.",
    "You remember when you arrived in Leeds.", "You leave Leeds.",
  ]) assert.equal(place(text, { where: "Leeds, England" }), york, text);
  assert.equal(place("", { where: "Leeds, England" }), york);
  assert.equal(place("You greet Rose.", { current: null }), null);
});

test("the player or scenario can establish an opening, before a generated retelling", () => {
  for (const opening of [
    "I begin in Rome, Italy.", "I wake up in Rome, Italy.", "Rome, Italy. A bell rings.",
    "I am in the woods near Rome, Italy.", "I arrive in Rome, Italy.",
  ]) {
    assert.deepEqual(place("You arrive in Leeds.", { opening, where: "Leeds, England" }), rome, opening);
  }
  assert.equal(place("You arrive in Leeds.", { opening: "I begin in York." }), york);
  assert.equal(place("You arrive in Leeds.", { opening: "I begin in a place called Eldervale." }), york);
  assert.equal(place("You wait.", { opening: "I feed Fox and ask about Rome." }), york);
  assert.equal(place("You wait.", { opening: "Fox and Rose watch me." }), york);
  assert.equal(place("You wait.", { opening: "Fox and the geese." }), york);
  assert.equal(place("You arrive at Paper Trail.", { meetings: ["The Paper-Trail"] }), york);
});

test("the last supported arrival wins and unnamed later pages keep the same object", () => {
  const arrived = place("You reach Leeds. Later, you arrive in San Luis, where Rose waits.");
  assert.deepEqual(arrived, { name: "San Luis", country: "England", lng: 5, lat: 42 });
  assert.equal(place("The Fox runs toward Leeds.", { current: arrived }), arrived);
  assert.equal(place("You return to San Luis.", { current: arrived }), arrived);
  assert.equal(place("You leave York for Leeds."), york);
  assert.equal(place("You leave York for Leeds.", { where: "Leeds, England" }).name, "Leeds");
  assert.equal(place("You travel to Leeds and meet Rose.").name, "Leeds");
  assert.equal(place("You get off the train in Leeds.").name, "Leeds");
  assert.equal(place("You arrive in Leeds. You enter the station.").name, "Leeds");
  assert.equal(place("You arrive in Vale.").lng, 18);
  assert.equal(place("", { arrival: "Leeds" }).name, "Leeds");
});

test("the pin stays abroad until the page establishes a move", () => {
  assert.equal(place("You read a letter from York.", { current: rome, where: "York, England" }), rome);
  assert.equal(place("You arrive in York.", { current: rome }), rome);
  assert.equal(place("You arrive in Florence.", { current: rome }).name, "Florence");
  assert.equal(place("You arrive in Rome."), york);
  assert.equal(place("You arrive in Rome, Spain."), york);
  assert.deepEqual(place("You arrive in Rome, Italy."), rome);
  assert.equal(place("You arrive in Rome, Italy. You travel to Florence.").name, "Florence");
  assert.deepEqual(place("Your train arrives in Rome, Italy."), rome);
  assert.deepEqual(place("You arrive in Rome.", { where: "Rome, Italy" }), rome);
  assert.deepEqual(place("You return to York, England.", { current: rome }), york);
  const legacy = { name: "Rome", lng: 6, lat: 42 };
  assert.equal(place("You arrive in York.", { current: legacy }), legacy);
});

test("arrival evidence does not require English capitalized words", () => {
  const spain = { current: { name: "Madrid", country: "Spain", lng: 8, lat: 42 } };
  assert.equal(place("Llegas a Sevilla y llamas a Rosa.", spain).name, "Sevilla");
  assert.equal(place("Mañana llegarás a Sevilla.", spain), spain.current);
  assert.equal(place("Vous arrivez à Leeds.").name, "Leeds");
  assert.equal(place("Du kommst in Leeds an.").name, "Leeds");
  assert.equal(place("تصل إلى Leeds.").name, "Leeds");
  assert.equal(place("आप Leeds पहुँचते हैं।").name, "Leeds");
  assert.equal(place("大阪に到着します。", { current: { name: "東京", country: "Japan", lng: 10, lat: 42 } }).name, "大阪");
});
