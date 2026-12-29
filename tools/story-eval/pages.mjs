import { normalizePerson } from "../../src/runtime/person.js";
import { buildPagesRequest, readPages } from "../../src/Game/AI/personChain.js";
import { pageChecks } from "./scenes.mjs";

function singlePage(id, name, friend, prior, happens, anchors, last) {
  const person = normalizePerson({ name, ready: true, people: [friend] });
  const soFar = prior.map(([title, text]) => ({ title, text, happens: text }));
  const at = soFar.length;
  const events = [{ date: "2008-05-17", hour: "in the afternoon", happens }];
  const request = buildPagesRequest(person, events, { at, soFar, last, from: "2008-05-16", language: "English" });
  return {
    id, kind: "page", task: "personPages", maxTokens: 480, request,
    evaluate(s) {
      const read = readPages(s, events, { at, soFar, you: person, names: [friend.name] });
      const checks = pageChecks(s);
      const lines = s.trim().split(/\r?\n/).filter(line => line.trim());
      checks.layout = lines.length === 2 && new RegExp("^#\\s*" + (at + 1) + "\\.\\s+\\S").test(lines[0]);
      if (!last) delete checks.question;
      checks.anchors = anchors.every(re => re.test(s));
      checks.noDemoLeak = !/\b(?:Bruno|Ilse|plums|freezer|ice hole)\b/i.test(s);
      checks.noVerbatimNote = !s.toLowerCase().includes(happens.toLowerCase());
      return { accepted: read.length === 1, checks };
    },
  };
}

export function pageCases() {
  return [
    singlePage("page-laundry", "Robyn", { name: "Gus", is: "the owner of my laundrette" }, [],
      "Gus finds an engagement ring caught in the washing machine. He puts it in a soap dish and telephones the last customer.",
      [/\bGus\b/i, /\bring\b/i, /\bsoap\b/i], false),
    singlePage("page-relay", "Tariq", { name: "Bea", is: "my swimming coach" }, [
      ["Early Start", "The pool opens an hour early for the relay."],
      ["A Vacancy", "Your teammate calls in sick. Bea has to find a replacement."],
    ], "Bea has two willing swimmers for the empty place in the relay. At the pool she asks you to choose between Ellis and Dan for tonight.",
    [/\bBea\b/i, /\bEllis\b/i, /\bDan\b/i, /\brelay\b/i], true),
    singlePage("page-market", "Cora", { name: "Vik", is: "my cousin and business partner" }, [
      ["Market Day", "You and Vik rent a stall selling soup."],
      ["Off Balance", "A folded menu steadies the short leg of the counter."],
      ["New Prices", "Vik has to correct the chalkboard twice."],
      ["Lunch", "The first customer wants to taste every soup."],
      ["Clean Bowls", "The last bowl of tomato soup sells."],
      ["Rain", "Customers run for cover. Only the onion soup is left."],
    ], "Vik carries the remaining onion soup to the bus shelter. He asks you whether to sell it or give it away here before the last bus leaves.",
    [/\bVik\b/i, /\bonion\b/i, /\bsoup\b/i, /\bbus\b/i], true),
  ];
}
