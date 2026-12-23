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

// ---- and what to answer, where nothing is typed ------------------------------------
//
// "in a diplomacy chat i can click the ai button and it generates a possible response
// given our country and the government in place" (a player, 2026-12-23). Offered in the
// same place and the same way: a proposal, never sent.

export const REPLY_TASK = "diplomaticReply";
const KINDS = Object.freeze([["agrees", "agrees on a condition"], ["asks for more before it answers", "makes an offer of its own"], ["declines and stays friendly", "refuses firmly"]]);
const ANSWERS = KINDS.flat();
// What another suggestion may do: first a kind of answer not seen yet, then whatever is left. (Shown the
// text the leader did not want, a small model gave it again word for word: it is never shown.)
export const answersLeft = (tried = []) => {
  const [fresh, left] = [KINDS.filter((kind) => !kind.some((answer) => tried.includes(answer))).flat(), ANSWERS.filter((answer) => !tried.includes(answer))];
  return fresh.length ? fresh : left.length ? left : ANSWERS;
};

//   government   the player's: [lines], its form, party and ideas; standing, how the two countries stand; pursuing,
//                what the player has ordered lately; figures, the country in figures; tried, what each
//                proposal seen so far did (ANSWERS)
export const buildReplyRequest = ({ speaker = "", leader = "", listeners = [], readers = [], said = [], government = [], pursuing = [], figures = "", standing = "", date = "", rules = "", language = "", tried = [] } = {}) => {
  const us = text(speaker, 80);
  const them = listeners.map((name) => text(name, 80)).filter(Boolean).slice(0, 12).join(", ") || "another government";
  const line = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });
  const answering = said.some((message) => text(message.speaker, 80) !== us);
  return {
    tool: {
      name: "submit_reply", description: "What the leader could say.",
      schema: {
        type: "object", additionalProperties: false, required: ["asked", "interest", "answer", "reply"],
        properties: {
          asked: line(10, 220, answering ? `What ${them} last asked of ${us}, or offered it, in one sentence.` : `What ${us} would gain most from talking to ${them} about, in one sentence.`),
          interest: line(20, 260, `What ${us} stands to win and to lose by it, for a government such as this one, in one sentence.`),
          answer: { type: "string", enum: answering ? answersLeft(tried) : ["makes an offer of its own"], description: "What this government does with it, by what it stands for and what it is pursuing." },
          reply: line(60, 620, `The words as they are spoken to ${them}: I, we, my government, our country, and never the speaker's own name or office. Two to four full sentences that do just that and speak of the matter itself.`),
        },
      },
    },
    systemPrompt: [
      `You are the adviser of ${text(leader, 80) || "the leader"} of ${us}, in an alternate-history strategy game, and suggest what to say to ${them}. The leader reads it and decides.`,
      "It serves this country under this government: its aims, its ideas, its means. What a figure or a mark out of 100 says is known to the leader, and is not quoted. It gives nothing away without a return, promises nothing the country cannot do, and does not make up agreements, figures or events that are not written here. A concrete next step is better than goodwill: who does what, on which terms, by when.",
      "The register of heads of government: courteous, clear, sure of itself. No letterhead, no flattery, no empty phrases.",
      [`[${us}]`, ...government.map((entry) => text(entry, 260)), text(figures, 420)].filter(Boolean).join("\n"),
      pursuing.length ? `What its government has ordered lately:\n${pursuing.slice(-6).map((entry) => `- ${text(entry, 160)}`).join("\n")}` : "",
      standing ? text(standing, 300) : "", readers.length ? `Who hears it: ${readers.slice(0, 12).map((one) => `${text(one.leader, 80)} of ${text(one.country, 80)}`).join(", ")}.` : "",
      date ? `The day is ${text(date, 20)}.` : "", text(rules, 400) ? `This world: ${text(rules, 400)}` : "",
      language ? `Write in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: said.length ? `The conversation so far:\n${said.slice(-8).map((message) => `${text(message.speaker, 80)}: ${text(message.text, 700)}`).join("\n")}\n\nWhat does ${us} say now?` : `Nothing has been said yet. How does ${us} open the conversation with ${them}?`,
  };
};
// { text, answer }, or null.
export const readReply = (answer) => {
  const said = text(answer?.reply, 1200).replace(/^["“](.*)["”]$/, "$1").trim();
  return said.length > 20 ? { text: said, answer: ANSWERS.includes(answer?.answer) ? answer.answer : "" } : null;
};
