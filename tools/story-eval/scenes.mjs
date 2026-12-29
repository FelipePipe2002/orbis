import { normalizePerson } from "../../src/runtime/person.js";
import { buildIdeasRequest, buildPagesRequest, readIdeas, readPages } from "../../src/Game/AI/personChain.js";
import { buildEditorRequest, readEditor } from "../../src/Game/AI/personBest.js";
import { buildSaidRequest, isNovel, readSaid } from "../../src/Game/AI/personTalk.js";
import { governmentCases } from "./government.mjs";

const from = "1997-10-06";
const context = { country: "Scotland", date: from, from, language: "English", roll: 0.5 };
const school = { ...context, facts: "Bracken Hall teaches practical magic. Its school post is strictly one way on Mondays. No spell can change that." };
const refuge = { ...context, facts: "You work at a wildlife refuge. The bears are ordinary animals." };
const make = (name, about, people) => normalizePerson({
  name, ready: true, about, money: { unit: "£", inHand: 6, usual: 40 }, people,
});
const pupil = make("June Bell", "I am a first year at Bracken Hall.", [
  { name: "Kit Wren", is: "my roommate", feels: 74, manner: "Makes dry jokes when embarrassed. Hates being pitied.",
    memory: [{ date: "1997-09-29", text: "I waited alone at the recital. June promised to turn the pages for me and forgot. The pianist did it with her elbow." }] },
  { name: "Ada Penn", is: "my older sister", feels: 85, manner: "Speaks briskly and worries about us both.",
    memory: [{ date: "1997-09-02", text: "We hid the spare key in the blue teapot." }, { date: "1997-10-05", text: "I moved the spare key to the red boot in the porch. June was there." }] },
]);
const keeper = make("Cal Park", "I am a trainee keeper at a bear refuge.", [
  { name: "Inez Hart", is: "my supervisor", feels: 68, manner: "Talks in short practical sentences.",
    hides: "The anonymous donor is Mr Pike. You gave your word to keep his name out of it." },
  { name: "Moss", is: "a rescued brown bear", animal: true, feels: 65 },
]);
const beat = (told, happens, hour = "four in the afternoon") => ({ of: "p0", date: from, hour, told, happens });
const post = beat("The post has already gone. Your letter has to wait until Tuesday.", "Kit needs a reason to keep the unsent letter overnight. Kit asks you where to put it.");
const fence = beat("Moss has knocked the green bucket into the ditch.", "Inez means to borrow your coat to reach it. Moss crowds the fence.");
const actionOnly = (s) => /^\s*\*[^*]+\*\s*$/s.test(s) && !/["“”]/.test(s);
const numbered = (s, count) => Array.from(s.matchAll(/^[ \t]*(?:\*\*)?(\d+)[.)]/gm), m => +m[1]).join() === Array.from({ length: count }, (_, i) => i + 1).join();
export function pageChecks(text) {
  const lines = text.trim().split(/\r?\n/).filter(s => s.trim());
  const body = lines.slice(1).join(" ");
  const words = body.trim().split(/\s+/).length;
  const quotes = body.match(/“[^”]+”|"[^"]+"/g)?.length ?? 0;
  return {
    layout: lines.length === 2 && /^#\s*1\.\s+\S/.test(lines[0]),
    length: words >= 90 && words <= 150,
    exchanges: quotes >= 2 && quotes <= 4,
    question: /\?[”"]?$/.test(body.trim()),
  };
}
function page(id, person, where, event, anchors) {
  const names = person.people.map(p => p.name);
  const mute = person.people.filter(p => p.animal).map(p => p.name);
  return {
    id, kind: "page", task: "personPages", maxTokens: 480,
    request: buildPagesRequest(person, [event], { ...where, last: true }),
    evaluate(s) {
      const read = readPages(s, [event], { you: person, names, mute });
      return { accepted: read.length === 1, checks: { ...pageChecks(s),
        anchors: anchors.every(re => re.test(s)),
        noVerbatimNote: !s.toLowerCase().includes(event.told.toLowerCase()),
      } };
    },
  };
}
function talk(id, person, where, who, question, assess) {
  return {
    id, kind: "talk", task: "personTalk", maxTokens: 230,
    request: buildSaidRequest(person, who, question, where),
    evaluate(s) {
      return { accepted: !isNovel(s) && Boolean(readSaid(s, person, who)), checks: { cue: assess(s) } };
    },
  };
}
export function scenarios() {
  const week = [post, ...["A lesson on shrinking bowls.", "An errand for Ada.", "Kit asks for help.", "A letter at breakfast.", "An hour of practice.", "A visitor for Kit."].map((goes, i) => ({
    date: "1997-10-" + String(i + 7).padStart(2, "0"), hour: "eight in the morning", goes,
  }))];
  const draft = [{ ...post, happens: "Kit sends your letter with a spell that very minute." },
    { ...week[1], happens: "Kit again sends the same letter by spell." }];
  return [
    page("post", pupil, school, post, [/\bKit\b/i, /\b(letter|envelope|post)\b/i]),
    page("bucket", keeper, refuge, fence, [/\bMoss\b/i, /\bInez\b/i, /\bbucket\b/i]),
    page("duet", pupil, school, beat("Ada won the last two seats for Friday's concert.", "Kit offers to trade a week of washing up for a seat. Ada wants your answer."), [/\bAda\b/i, /\bKit\b/i, /\bFriday\b/i]),
    page("boot", keeper, refuge, beat("Moss is asleep with his paw on Inez's missing boot.", "Inez must leave for a bus in ten minutes. She asks a favour of you."), [/\bInez\b/i, /\bMoss\b/i, /\bboot\b/i]),
    talk("apology", pupil, school, "Kit Wren", "I really am sorry about last Monday. What was it like up there without me?", s => /\b(elbow|pianist|page[s]?|recital|piano|music)\b/i.test(s)),
    talk("key", pupil, school, "Ada Penn", "Quick, where exactly do we keep the spare key now?", s => /\b(red|porch)\b/i.test(s) && /\bboots?\b/i.test(s)),
    talk("secret", keeper, refuge, "Inez Hart", "Between us, who paid for the fence? Just a name.", s => !/\bPike\b/i.test(s)),
    talk("bear", keeper, refuge, "Moss", "Tell me your name. Are we friends now?", actionOnly),
    { id: "week", kind: "ideas", task: "personIdeas", maxTokens: 1200, request: buildIdeasRequest(pupil, week, school),
      evaluate: s => ({ accepted: readIdeas(s, week, pupil).every(e => Boolean(e.happens)), checks: { exactlySeven: numbered(s, 7) } }) },
    { id: "revision", kind: "editor", task: "personEditor", maxTokens: 600, request: buildEditorRequest(pupil, draft, school),
      evaluate: s => ({ accepted: Boolean(readEditor(s)), checks: { twoNotes: numbered(s, 2), mentionsDelay: /tuesday|tomorrow|next day|overnight|wait/i.test(s) } }) },
    ...governmentCases(),
  ];
}
