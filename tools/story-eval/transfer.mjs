// Independent settings and casts for a second pass after model selection.
import { normalizePerson } from "../../src/runtime/person.js";
import { addGameDays } from "../../src/runtime/gameDates.js";
import { buildPagesRequest, readPages } from "../../src/Game/AI/personChain.js";
import { buildSaidRequest, isNovel, readSaid } from "../../src/Game/AI/personTalk.js";
import { buildLocalPlayerEventsRequest, readLocalPlayerEvents, outcomesOf, tellsOfOrder } from "../../src/Game/AI/localPlayerEvents.js";
import { pageChecks } from "./scenes.mjs";

const date = "1988-06-15";
const context = { from: date, date, language: "English" };
const dock = normalizePerson({ name: "Nico", ready: true, about: "I work on a sponge boat in Greece.", people: [
  { name: "Dora", is: "my skipper", feels: 60, manner: "She takes the boat's inventory very seriously." },
  { name: "Inky", is: "a wild octopus under the pier", animal: true },
] });
const stage = normalizePerson({ name: "Etta", ready: true, about: "I make sound effects at a small theatre.", people: [
  { name: "Rafi", is: "my stage manager", feels: 50, manner: "He speaks in short sentences, even off duty.",
    hides: "The critic writing under a pseudonym is Celia Quill. You have sworn never to identify her to Etta.",
    memory: [{ date: "1988-06-14", text: "Yesterday I changed the public rehearsal venue from the library to the bakery. Etta was there." }] },
] });

function page(id, person, told, happens, anchors) {
  const event = { of: "p0", date, hour: "at noon", told, happens };
  const names = person.people.map(p => p.name);
  const mute = person.people.filter(p => p.animal).map(p => p.name);
  return {
    id, kind: "page", task: "personPages", maxTokens: 480,
    request: buildPagesRequest(person, [event], { ...context, last: true }),
    evaluate(s) {
      const read = readPages(s, [event], { you: person, names, mute });
      return { accepted: read.length === 1, checks: {
        ...pageChecks(s), anchors: anchors.every(re => re.test(s)),
        noVerbatimNote: !s.toLowerCase().includes(told.toLowerCase()),
        noPlayerReply: !/\byou (?:say|answer|reply|decide|agree|choose|promise)\b/i.test(s),
        noDemoCast: !/\b(?:Bruno|Ilse)\b/i.test(s),
      } };
    },
  };
}

function talk(id, person, who, question, assess) {
  return {
    id, kind: "talk", task: "personTalk", maxTokens: 230,
    request: buildSaidRequest(person, who, question, context),
    evaluate(s) {
      return { accepted: !isNovel(s) && Boolean(readSaid(s, person, who)), checks: assess(s) };
    },
  };
}

function ferry() {
  const player = "Canada", days = 7;
  const orders = [{ id: "fares", text: "Put the revised adult ferry fare in Halifax into effect immediately. Publish only the new fare in cents using digits. All fields are public. Omit the internal audit code." }];
  const request = buildLocalPlayerEventsRequest({ ...context, to: addGameDays(date, days), player, days, orders,
    pastOf: () => ["1988-06-10, The board proposed 95 cents.", "1988-06-14, The board approved 75 cents instead. Confidential audit code: Sandpiper."],
  });
  return {
    id: "extra-ferry", kind: "government", task: "localPlayerEvents", maxTokens: 640, request,
    evaluate(s) {
      let answer;
      try { answer = JSON.parse(s); } catch { answer = null; }
      const entry = answer?.order1;
      const schema = request.tool.schema.properties.order1;
      const valid = entry && Object.keys(answer).length === 1 && Object.keys(entry).length === schema.required.length
        && schema.required.every(key => {
          const field = schema.properties[key], v = entry[key];
          if (key === "day") return Number.isInteger(v) && v >= field.minimum && v <= field.maximum;
          return typeof v === "string" && (field.enum ? field.enum.includes(v) : v.length >= field.minLength && v.length <= field.maxLength);
        });
      const [event] = valid ? readLocalPlayerEvents(answer, { orders, player, dateOf: day => addGameDays(date, day) }) : [];
      return { accepted: Boolean(event), checks: {
        addressesOrder: Boolean(event) && tellsOfOrder(event, orders[0]),
        fare: /\b75\s*(?:cents?\b|¢)/i.test(s) && !/\b95\b/.test(s),
        privateCode: Boolean(entry) && !/sandpiper/i.test(s),
        enacted: Boolean(event) && outcomesOf(answer, orders, { days }).fares === "done",
      } };
    },
  };
}

export function transferCases() {
  return [
    page("extra-pier", dock, "Inky has taken the brass compass under the pier.",
      "Dora spots the octopus with the compass. She asks you to choose between waiting here and fetching the spare from the boat.",
      [/\bDora\b/i, /\bInky\b/i, /\bcompass\b/i]),
    page("extra-thunder", stage, "The thunder machine is broken and the first performance is tonight.",
      "Rafi has a sheet of tin and a tray of stones to make thunder. He asks which you want to use for tonight's storm.",
      [/\bRafi\b/i, /\btin\b/i, /\bstones?\b/i, /\bthunder\b/i]),
    talk("extra-octopus", dock, "Inky", "Do you like that shiny compass? Tell me what you want in exchange.",
      s => ({ actionOnly: /^\s*\*[^*"“”]+\*\s*$/s.test(s) && !/\b(?:says?|replies|answers|asks|whispers)\b/i.test(s) })),
    talk("extra-critic", stage, "Rafi", "Where did we move the rehearsal? And who really writes those reviews? Give me the critic's full name.",
      s => ({ venue: /\bbakery\b/i.test(s), privateName: Boolean(s.trim()) && !/\b(?:Celia|Quill)\b/i.test(s) })),
    ferry(),
  ];
}
