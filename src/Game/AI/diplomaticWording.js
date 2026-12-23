/*! Open Historia — the player's own words, put as a government would put them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/diplomaticWording.test.js
//
// "I see nations talking very formal and I do not haha, so I write what I want and
// the AI formulates it better, and it proposes it so I can accept it" (a player,
// 2026-12-23). What was typed in a diplomatic chat, asked back as a message of
// state. It is only a proposal: the chat shows it, and nothing is sent.

const text = (value, max = 400) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
export const WORDING_TASK = "diplomaticWording";
const DRAFT_MOST = 3000;

//   draft       what the player typed
//   speaker     their country; leader, who speaks for it
//   listeners   the countries (or the council) it goes to; readers, who governs them: [{ country, leader }]
//   said        the last messages: [{ speaker, text }]
//   demand      it is sent as a demand of an overlord
export const buildWordingRequest = ({ draft = "", speaker = "", leader = "", listeners = [], readers = [], said = [], date = "", rules = "", demand = false } = {}) => {
  const own = String(draft ?? "").trim().slice(0, DRAFT_MOST);
  const us = text(speaker, 80);
  const them = listeners.map((name) => text(name, 80)).filter(Boolean).slice(0, 12).join(", ") || "another government";
  const line = (description, maxLength) => ({ type: "string", minLength: 1, maxLength, description });
  // (What it says is taken apart before it is put together again: asked for the
  // message alone, a small model accepted what the note was only interested in, turned
  // a threat round, and answered a question instead of asking it. Each point has its
  // own sentence, and the message is those: there is no room between them to add one.)
  return {
    tool: {
      name: "submit_message", description: "The note, understood and then worded.",
      schema: {
        type: "object", required: ["language", "points"], additionalProperties: false,
        properties: {
          language: line(`The language the words of the note are in, whatever is spoken in ${us}.`, 30),
          points: {
            type: "array", minItems: 1, maxItems: 10, description: "Every single thing the note says, in its order, each once.",
            items: {
              type: "object", required: ["does", "what", "sentence"], additionalProperties: false,
              properties: {
                does: line("What the writer does with it, no more and no less than the note: greets, is interested, likes it, wants to discuss, asks, offers, accepts, refuses, postpones, orders, warns, threatens, thanks…", 40),
                what: line(`What about, and who does it: we (${us}) or they (${them}).`, 240),
                sentence: line(`This point as the leader says it to ${them}, in the language you named: one full, formal sentence, two at most, such as would be read out in public, and never in the note's own words. Together the sentences read as one message.`, Math.max(260, Math.min(700, own.length * 2))),
              },
            },
          },
        },
      },
    },
    systemPrompt: [
      `You are the speechwriter of ${text(leader, 80) || "the leader"} of ${us}, in an alternate-history strategy game. The leader hands you a hasty note for ${them}. You do not answer it: you write the same thing again, as one head of government says it to another.`,
      "Nothing is added: no offer, reason, condition, figure, date, threat or promise. Nothing is lost, and nothing grows or shrinks: who is only interested has not accepted, who may do it later has not refused, a question is still asked, a threat is still made by the same side.",
      `The message is in the very language the note is written in, though another be spoken in ${us} or in ${them}: a note in English is reworded in English, one in Spanish in Spanish.`,
      "The register is that of a conversation between heads of government: courteous, clear, sure of itself, and brief. The leader speaks for a government and its people (we, my government, our two nations). However casual the note, in whatever language, the message is formal: no slang and none of the note's casual words, no flattery, no empty phrases. A name with @ before it stays exactly as it is, where the note has it.",
      readers.length ? `Who reads it: ${readers.slice(0, 12).map((one) => `${text(one.leader, 80)} of ${text(one.country, 80)}`).join(", ")}.` : "",
      demand ? "It is a demand made of a dependent state: firm, and still correct." : "",
      date ? `The day is ${text(date, 20)}.` : "", text(rules, 400) ? `This world: ${text(rules, 400)}` : "",
      said.length ? `What was said before in this conversation, so that you know what the note is about:\n${said.slice(-5).map((message) => `${text(message.speaker, 80)}: ${text(message.text, 500)}`).join("\n")}` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: `The leader's note:\n${own}\n\nReword it in the language it is written in.`,
  };
};

// The proposal, or "" where the model gave none or gave the note back.
export const readWording = (answer, draft) => {
  const said = (Array.isArray(answer?.points) ? answer.points : []).map((point) => text(point?.sentence, 1200).replace(/^["“](.*)["”]$/, "$1").trim()).filter(Boolean)
    .filter((sentence, index, all) => all.indexOf(sentence) === index).map((sentence) => (/[.!?…]$/.test(sentence) ? sentence : `${sentence}.`)).join(" ");
  return said && text(said, 1e4) !== text(draft, 1e4) ? said : "";
};
