/*! Orbis — first rounds and the tools available in a game, AGPL-3.0-or-later (see LICENSE). */
import { controlGuide, panelControls } from "./guideControls.js";

// A lesson opens a screen. Submitting, sending, applying and advancing time
// are deliberately absent from this list of destinations.
const life = [
    {
        to: "me", label: "Myself", icon: "person", title: "Meet your character",
        text: "Life shows where you are and how you feel. Check People for friends and Money for what you can spend. Choose one thing to change.",
        example: "I need work. I know the baker, and I have enough money for two more days.",
    },
    {
        to: "actions", label: "Actions", icon: "orders", title: "Make a plan",
        text: "Write what you try, where and with whom. Choose Add plan. You can still change your plans before time passes.",
        example: "I visit the bakery before dawn and ask for a morning shift. I offer to help unload the flour.",
    },
    {
        to: "skip", label: "Time", icon: "time", title: "Choose how far to go",
        text: "Pick A few hours for one scene or 1 day for a full day. Check your plans and the end date before choosing Let time pass.",
        example: "Give the baker a morning to answer. A longer jump could take you past your first day at work.",
    },
    {
        to: "history", label: "Events", icon: "book", title: "Step into a scene",
        text: "Read My days in Events. Choose Step in to speak or act. When you are done, choose What do you do next? to finish the scene and open Actions.",
        example: "The baker points at the sacks. I roll up my sleeves and ask where the flour goes.",
    },
    {
        to: "chat", label: "Talk", icon: "chat", title: "Keep in touch",
        text: "Choose someone you know in Talk. A conversation takes no game time. If you agree to meet regularly, check Actions → Under way for the day and place.",
        example: "Could we meet here every Monday morning for a baking lesson?",
    },
];
const government = [
    {
        to: "country", label: "My country", icon: "flag", title: "Choose a priority",
        text: "Politics shows who holds power. Check Diplomacy for allies and Economy for the state of your country. Pick one problem to solve.",
        example: "Floods keep closing the market road. My priority is getting food to nearby towns.",
    },
    {
        to: "actions", label: "Actions", icon: "orders", title: "Give an order",
        text: "Write who should do what and name a limit. Choose Queue action. Look under Queued actions to check your orders.",
        example: "Send road crews to inspect the market bridge today. Keep one lane open if safe and report the cost of repairs.",
    },
    {
        to: "skip", label: "Time", icon: "time", title: "Run a short round",
        text: "Each duration shows when the round will end. Check the date before choosing Let time pass. Follow progress in Events.",
        example: "Choose 1 day for an inspection. Give a construction project longer, and check its progress between rounds.",
    },
    {
        to: "history", label: "Events", icon: "book", title: "Read what happened",
        text: "Next event follows the map as it changes. Show all events reveals the rest. End round here lets you discard the events you have not seen.",
        example: "Did the road reopen? Look for a report from the crews before you promise a reopening date.",
    },
    {
        to: "results", label: "Results", icon: "check", title: "Check the outcome",
        text: "Results shows what came of your orders. Expand a result to see its effects. Check Projects for longer work.",
        example: "The bridge needs repairs. I arrange a ferry while the crews work.",
    },
];

export const firstRound = person => person ? life : government;

// Keep the guide in step with the dock and the conditional military controls.
export function guideTools({ person, social, fronts, espionage }) {
    const tools = [
        ["actions", "orders", "Actions", person
            ? "Write a plan or choose an idea. You can queue up to four plans for the next round."
            : "Give orders, review your queue or set a private goal for your government."],
        ["skip", "time", "Time", "Choose a duration, check the end date or undo the last round."],
        ["history", "book", "Events", "Follow the current simulation or read the latest round."],
        ["viewer", "undo", "Events / Timeline", "Browse your history, compare stats and chats or preview a return to an earlier round."],
        ["results", "check", "Results", person ? "See which plans worked, failed or need more time." : "Check which orders took effect and why others failed."],
        ...(person ? [
            ["going", "time", "Under way", "Find ongoing plans, appointments and weekly meetings."],
            ["me", "person", "Myself", "Check your stats, money and relationships, choose a skill to practise or review your story and rules."],
            ["chat", "chat", "Talk", "Find friends, reply to a request or arrange a meeting. Search old chats by name."],
        ] : [
            ["projects", "orders", "Projects", "Track longer operations, plan a project or find work already under way."],
            ["country", "flag", "My country", "Look up your country's stats, government and relations."],
            ["advisor", "person", "Advisor", "Ask for advice, compare options and discuss a proposal before giving orders."],
            ["chat", "chat", "Diplomacy", espionage
                ? "Chat with governments in Contacts, vote in Institutions or manage spy networks in Intelligence."
                : "Chat with one or more governments in Contacts. Join a council or vote in Institutions."],
            ["forces", "swords", "Forces", "Find your military units on the map and review available deployments."],
            ...(fronts ? [["war-room", "swords", "War Room", "Review the front, prepare orders and rehearse the next move."]] : []),
        ]),
        ...(social ? [["social", "social", "Rostra", "Read public posts and write one of your own. For a private conversation, use chat."]] : []),
        ["news", "news", "News", "Browse newspaper editions to see what made the headlines."],
        ["map", "map", "Map", person
            ? "Search for a place with the magnifying glass. Select a region and choose Travel here to draft a plan."
            : "Search for places or units with the magnifying glass. Political shows ownership. Diplomatic shows relations."],
        ["ai", "settings", "AI settings", "Choose a model or check the connection if a turn gets stuck."],
        ["general", "settings", "General settings", "Adjust the language, appearance, motion and privacy settings."],
    ];
    const controls = panelControls({ person, espionage });
    return tools.map(([to, icon, label, text]) => ({ to, icon, label, text, controls: controls[to] ?? [] }));
}

const searchable = words => words.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function findTools(tools, query, lookup) {
    const term = searchable(query.trim());
    if (!term) return tools;
    const words = term.split(/\s+/);
    const exact = [], matches = [], buttons = [];
    for (const tool of tools) {
        const panel = searchable([tool.label, tool.text, lookup?.(tool.label), lookup?.(tool.text)].join(" "));
        if (words.every(word => panel.includes(word))) matches.push(tool);
        const seen = new Set();
        for (const control of tool.controls) {
            const { label } = controlGuide[control];
            if (label === tool.label || seen.has(label)) continue;
            seen.add(label);
            const names = [label, lookup?.(label)].filter(Boolean).map(searchable);
            if (names.includes(term)) exact.push({ ...tool, control });
            else if (words.every(word => names.some(name => name.includes(word)))) buttons.push({ ...tool, control });
        }
    }
    // Keep task searches such as "weekly meetings" on their destination
    // when only part of another control's name also matches.
    return matches.length ? [...exact, ...matches] : [...exact, ...buttons];
}

export function guidePage(topic, person) {
    const to = { events: "history", timeline: "skip", rostra: "social" }[topic] || topic;
    const lesson = firstRound(person).findIndex(row => row.to === to);
    return { step: Math.max(lesson, 0), directory: Boolean(topic && lesson < 0), topic: to };
}
