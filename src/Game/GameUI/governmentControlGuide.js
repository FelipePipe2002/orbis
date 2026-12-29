/*! Orbis — controls in a country's first round, AGPL-3.0-or-later (see LICENSE). */

// Only controls with an order are on the short route. Everything else is
// there for a player who stops to explore. Choose by control, never by a
// party name, a translated label or the contents of a player's order.
import { editGuide } from "./queuedEditGuide.js";

const queued = {
    "gov-edit-queued": editGuide.edit,
    "gov-queued-text": editGuide.text,
    "gov-save-queued": editGuide.save,
    "gov-cancel-queued": editGuide.cancel,
};

const me = {
    "shared-myself": {
        label: "Myself",
        text: "Return to your own life. Check your health, money and friendships before making a plan.",
    },
};

const country = {
    "shared-country": {
        label: "My country",
        text: "See the government and conditions where you live. Your character still decides only what they personally try.",
    },

    // A flood, a stranded market and a decision about the bridge.
    "gov-politics": {
        label: "Politics", order: 10,
        text: "Look for who holds power and who might oppose you. The groups you see depend on how this country is governed.",
        example: "The river has cut the market off. Who could win support for emergency repairs?",
    },
    "gov-diplomacy": {
        label: "Diplomacy", order: 20,
        text: "Check relationships, agreements and wars before you ask for help. Open a country's record for a closer look.",
        example: "The nearest ferry belongs to a neighbour. Are you on speaking terms?",
        challenge: "Where would you check your agreements before asking a neighbour for help?",
    },
    "gov-economy": {
        label: "Economy", order: 30,
        text: "Read the country's figures before deciding how much to promise. Look at what has changed since the last assessment.",
        example: "If prices are rising, ask what a delay would add to the cost of the bridge.",
    },
    "gov-national": {
        label: "National", order: 30,
        text: "This world tracks its own measures. Pick one that your plan could change and check it again after the round.",
    },
    "gov-ranking": {
        label: "Ranking", order: 40,
        text: "Choose a measure to compare countries. A tilde (~) marks an estimate, and countries without a figure may be missing.",
        challenge: "Where can you compare many countries on one measure?",
    },
    "gov-compile": {
        label: "Compile parties",
        text: "Ask the AI to fill in missing details about the government and parties. This uses a request.",
    },
    "gov-recompile": {
        label: "Compile again",
        text: "Ask the AI for a fresh account of this government and its parties. The details can change.",
    },
    "gov-party": {
        label: "Inspect a party",
        text: "Select a party to read about its position and support. Look for allies before bringing a proposal to a vote.",
    },
    "gov-bloc": {
        label: "Inspect a power bloc",
        text: "Read about this group's influence and interests. Consider what it stands to gain from your plan.",
    },
    "gov-parties": {
        label: "Political parties",
        text: "Switch to the parties and their support. Seat counts appear where the country has a legislature and its numbers are known.",
    },
    "gov-blocs": {
        label: "Power blocs",
        text: "See which groups wield influence outside the party list. A group can be powerful without holding seats.",
    },
    "gov-institutions": {
        label: "Institutions",
        text: "Expand the list of institutions or collapse it to the first few entries.",
    },
    "gov-findings": {
        label: "Intelligence findings",
        text: "Expand or shorten the list of reports already available to you. This does not send out an agent.",
    },
    "gov-group": {
        label: "Show territory",
        text: "Move the map to the regions this group controls. There must be a known area to show.",
    },
    "gov-relation": {
        label: "Read a relationship",
        text: "Open a summary of relations between these two governments. Select the row again to close it.",
    },
    "gov-counterpart": {
        label: "Inspect country",
        text: "Switch to the other country's record. You keep playing as your own government.",
    },
    "gov-subject": {
        label: "Inspect a subject",
        text: "Open this dependent country's record to see how it is faring under its current arrangement.",
    },
    "gov-relation-search": {
        label: "Find a relationship",
        text: "Narrow the list by typing a name. Erase the search to bring the full list back.",
    },
    "gov-sort-relations": {
        label: "Sort relationships",
        text: "Put close partners or strained relationships first, or browse countries by name.",
    },
    "gov-war-history": {
        label: "See the war on the timeline",
        text: "Go to the linked event to read what happened. This leaves the outcome of the war untouched.",
    },
    "gov-compare": {
        label: "Choose a measure",
        text: "Rank countries by the figure you care about. Changing the measure starts a fresh list.",
    },
    "gov-country-row": {
        label: "Open a ranked country",
        text: "Select a row to inspect that country. Follow a surprising figure back to its record.",
    },
    "gov-rank-all": {
        label: "Show every country",
        text: "Expand the ranking to include the rest of the countries with a figure for this measure.",
    },
    "gov-frequency": {
        label: "Update schedule",
        text: "Choose how often the world figures are reviewed in game time. Choose Only when I ask for manual updates.",
    },
    "gov-update-world": {
        label: "Update now",
        text: "Review the effects of recent events across countries now. This can use an AI request and is unavailable once today’s figures are current.",
    },
    "gov-refresh-menu": {
        label: "Refresh options",
        text: "Open the choices for updating this country's figures. Check the request cost before you proceed.",
    },
    "gov-custom-refresh": {
        label: "Refresh national figures",
        text: "Use one request to update the measures chosen for this world.",
    },
    "gov-refresh": {
        label: "Refresh",
        text: "Check whether the country has changed since its last assessment. Only a change uses a request.",
    },
    "gov-rebuild-question": {
        label: "Rebuild from scratch",
        text: "Review the warning before replacing the current figures. You still have a chance to cancel.",
    },
    "gov-rebuild": {
        label: "Confirm rebuild",
        text: "Use one request to replace this country's current figures with a fresh assessment. Cancel if you want to keep them.",
    },
    "gov-cancel-rebuild": {
        label: "Cancel rebuild",
        text: "Keep the current figures and return to the refresh options.",
    },
    "gov-retry": {
        label: "Try again",
        text: "Retry the assessment that failed. Check your connection first if the last request timed out.",
    },
    "gov-chart": {
        label: "Advanced statistics",
        text: "Open a chart of earlier figures. Compare dates to see when a change began.",
    },
    "gov-range": {
        label: "Time range",
        text: "Show the last few years or the whole recorded history. The game clock stays where it is.",
    },
    "gov-series": {
        label: "Compare a measure",
        text: "Add or remove this measure on the chart. Compare two lines around the date of a major event.",
    },
};

const actions = {
    // Writing a draft, saving an order and letting time pass are separate.
    "gov-write": {
        label: "Write an order", order: 10,
        text: "Name the people responsible, what they should do and one limit. Use Shift+Enter for another line.",
        example: "Send engineers to inspect the bridge today. Keep one lane open if safe and report repair costs by dusk.",
        challenge: "Where would you type your own instructions for the engineers?",
    },
    "gov-order-type": {
        label: "Order type",
        text: "Choose Planning only to get a proposal. After that order receives an answer, you can approve work and payments separately.",
    },
    "gov-order-plan": {
        label: "Choose a proposal",
        text: "Select the earlier planning order covered by this decision or report.",
    },
    "gov-order-actor": {
        label: "Responsible person or office",
        text: "Name who carried out the unauthorized work or payment.",
    },
    "gov-order-evidence": {
        label: "Evidence of the work",
        text: "Give a source for what happened, such as a signed inspection report.",
    },
    "gov-order-amount": {
        label: "Amount paid",
        text: "Enter the amount on the receipt, including the currency.",
    },
    "gov-order-receipt": {
        label: "Receipt reference",
        text: "Include the name or code of the receipt that confirms this payment.",
    },
    "gov-example": {
        label: "Use an example", order: 20,
        text: "Fill the empty writing box with a sample order. You can change every word before queuing it, and it costs no AI request.",
        example: "Replace the general question about roads with the name of the flooded crossing.",
        challenge: "How can you get a sample draft without spending an AI request?",
    },
    "gov-submit": {
        label: "Queue action", order: 30,
        text: "Write something first. This saves your order for the next round and leaves time still so you can add another order.",
        example: "Queue the inspection, then arrange a temporary ferry in case the bridge closes.",
    },
    "gov-duration": {
        label: "Choose duration", order: 30,
        text: "Your orders are waiting. Open the clock to check how far to go before you let time pass.",
        example: "One day lets you read the inspection report before committing to repairs.",
    },
    "gov-actions": {
        label: "Actions",
        text: "Write instructions for the next round and check what you have queued. The number counts waiting orders.",
    },
    "gov-brainstorm": {
        label: "Brainstorm",
        text: "Open an editable question for your advisor. Send it when you want to discuss possible orders.",
        example: "What can we do for the market traders if the bridge stays closed all week?",
    },
    "gov-suggest": {
        label: "AI Suggestions",
        text: "Ask the AI for fresh ideas based on the situation and your goals. Read the proposals before choosing one to queue.",
    },
    "gov-pick": {
        label: "Queue a suggestion",
        text: "Select this proposal to add it to your orders. A check mark means it is already queued.",
    },
    "gov-fold": {
        label: "Switch lists",
        text: "Switch between the AI's proposals and your queued orders. Only the orders in the queue go into the next round.",
    },
    "gov-remove": {
        label: "Delete action",
        text: "Take this order out of the queue. Removing a unit order can also undo the move or deployment you just planned.",
    },
    "gov-improve": {
        label: "Improve action text",
        text: "Compare the suggested order with your draft. Choose Keep my draft or Replace draft before you queue it.",
    },
    "gov-stop": {
        label: "Stop generating",
        text: "Stop the rewrite and keep the words you typed. You can continue editing the draft yourself.",
    },
    "gov-report": {
        label: "Report details",
        text: "Copy error details or save a log if diagnostics are on. Read it for private information before sharing it.",
    },
    "gov-set-goal": {
        label: "Set a standing goal",
        text: "Give your advisor and the simulation a private aim across rounds. Foreign leaders do not see it.",
        example: "Keep food reaching the market every day, even if the river rises again.",
    },
    "gov-show-goal": {
        label: "Standing goal",
        text: "Expand or fold your goal and its latest assessment. Folding it leaves the goal in force.",
    },
    "gov-edit-goal": {
        label: "Edit goal",
        text: "Revise your standing goal or clear it once you no longer need it.",
    },
    "gov-goal-text": {
        label: "Describe your goal",
        text: "Write the long-term outcome you want. Give individual orders in Actions to work towards it.",
    },
    "gov-save-goal": {
        label: "Save goal",
        text: "Make this your standing goal. Future advice and suggestions can take it into account.",
    },
    "gov-cancel-goal": {
        label: "Cancel edit",
        text: "Discard your draft and leave any saved goal in place.",
    },
    "gov-clear-goal": {
        label: "Clear goal",
        text: "Remove the standing goal. This leaves orders you already queued in place.",
    },
    "gov-assess": {
        label: "Assess progress",
        text: "Ask the AI how close you are to your goal. Treat the percentage as its judgment and read the reasons behind it.",
    },
    "gov-progress": {
        label: "Read the assessment",
        text: "Expand the latest assessment to see gains, obstacles and possible next steps without asking the AI again.",
    },
};

const results = {
    // Give a useful next move even before a first result exists.
    "gov-results": {
        label: "Results",
        text: "See the outcomes of earlier orders and decisions. Give an order and let time pass to get your first result.",
    },
    "gov-open-results": {
        label: "See what happened",
        text: "Jump to Results to see what changed after your earlier orders.",
    },
    "gov-check-results": {
        label: "Results", order: 10,
        text: "Look for the outcome of each order after time passes. If a report is missing, check Events before issuing the same instructions again.",
        example: "The engineers finished their inspection. Did they actually reopen the bridge?",
        challenge: "Which tab shows whether yesterday's orders succeeded?",
    },
    "shared-outcome": {
        label: "Read the outcome", order: 20,
        text: "Expand a long entry to read it in full and see the story when one was recorded. Choose Show less to fold it away.",
    },
};

const projects = {
    "gov-ongoing": {
        label: "Projects", order: 30,
        text: "For work that takes several rounds, look here for milestones and delays. You can also ask your advisor to plan a new project.",
        example: "The inspection took one day. Rebuilding the bridge could take months.",
        challenge: "Which tab tracks milestones for work that lasts several rounds?",
    },
    "gov-projects": {
        label: "Projects",
        text: "Open the board to track longer efforts, change priorities and ask your advisor about unfinished work.",
    },
    "gov-plan": {
        label: "Plan a project", order: 10,
        text: "Start a draft for your advisor to help plan a first step and milestone. You can edit the question before sending it.",
        example: "How soon can we replace the old crossing, and what must happen first?",
        challenge: "How would you ask your advisor to map out a new effort?",
    },
    "gov-backfill": {
        label: "Review existing projects", order: 20,
        text: "Open a draft asking your advisor to find important work already underway. Review and send the question to request a check.",
    },
    "gov-project-search": {
        label: "Search projects",
        text: "Type part of a name to narrow the board. Owner, status and tag filters still apply.",
    },
    "gov-sort": {
        label: "Sort projects",
        text: "Change the order of the list without changing which projects get attention in the simulation.",
    },
    "gov-owners": {
        label: "All owners",
        text: "See your efforts alongside known foreign ones. You can still filter the list by tags or status.",
    },
    "gov-mine": {
        label: "Mine", order: 10,
        text: "Show your own projects and operations. You can set a priority or call off work that is still running.",
    },
    "gov-foreign": {
        label: "Foreign",
        text: "Show other powers' projects that your government knows about. Ask for advice on how to respond.",
    },
    "gov-closed": {
        label: "Closed",
        text: "See completed, failed or cancelled work. The last recorded progress stays on the board.",
    },
    "gov-running": {
        label: "Running",
        text: "Return to work still underway. Your other filters stay in place.",
    },
    "gov-recover": {
        label: "Find hidden entries",
        text: "Change the filters to reveal available projects. The button shows which filter will change.",
    },
    "gov-tags": {
        label: "Tags",
        text: "Pick one or more subjects. A project stays visible if it matches any of the selected tags.",
    },
    "gov-tag-search": {
        label: "Find a tag",
        text: "Type part of a tag to find it in the list. Select the tag to filter the board.",
    },
    "gov-tag": {
        label: "Toggle a tag",
        text: "Select this subject to include matching projects. Select it again to remove it from the filter.",
    },
    "gov-tags-clear": {
        label: "Clear selection",
        text: "Remove all tag filters at once. This keeps the projects and their tags intact.",
    },
    "gov-brief": {
        label: "Ask advisor",
        text: "Open an editable question about this effort. Ask what is holding it up and what you could order next.",
    },
    "gov-foreign-brief": {
        label: "What do we know?",
        text: "Draft a request for a briefing on another country's project. Check how recent the information is.",
    },
    "gov-counter": {
        label: "Our options",
        text: "Ask your advisor how to respond to a rival's project. You decide which measures to pursue.",
    },
    "gov-project-map": {
        label: "Show on map",
        text: "Find the project's location or a linked marker or unit. The map moves without moving troops.",
    },
    "gov-activity": {
        label: "Activity",
        text: "Expand the list of events tied to this project. Compare recent reports with the next milestone.",
    },
    "gov-high": {
        label: "High priority",
        text: "Give this work special attention in briefings and future rounds. Progress still depends on what happens.",
    },
    "gov-normal": {
        label: "Normal priority",
        text: "Return this project to ordinary priority alongside your other work.",
    },
    "gov-low": {
        label: "Low priority",
        text: "Let the project wait while urgent work takes precedence. It stays open.",
    },
    "gov-abandon": {
        label: "Abandon",
        text: "Start closing this project. Confirm with a second click or click elsewhere to leave it running.",
    },
    "gov-confirm-abandon": {
        label: "Confirm abandon",
        text: "Stop the work now and move its record to Closed. The progress it reached stays in the record.",
    },
};

export const governmentPanels = {
    me, country, actions: { ...queued, ...actions }, results, projects,
};
export const governmentControlGuide = Object.assign({}, ...Object.values(governmentPanels));
