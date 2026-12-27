/*! Orbis — the Advisor drawer, AGPL-3.0-or-later (see LICENSE). */
export const advisorControlGuide = {
    "advisor-recipient": {
        label: "Choose who to ask", order: 10,
        text: "This name shows who will hear your next question. Open the list to switch conversations.",
        example: "The bridge flooded. Ask your chief advisor about the budget and a trader about the market.",
        challenge: "Which control lets you switch back to a conversation you already started?",
    },
    "advisor-add": {
        label: "Add a contact", order: 20,
        text: "Give someone a name and a role to hear a fresh point of view. People outside government draw on public events and their own conversations with you.",
        example: "Try a ferry captain who knows where the current runs fastest.",
        challenge: "Where would you introduce a ferry captain to your list of contacts?",
    },
    "advisor-write": {
        label: "Ask a question", order: 30,
        text: "Give the problem, a limit and the decision you face. Use Shift+Enter on a keyboard to start another line.",
        example: "The bridge is out. Compare hiring two ferries with sending trucks the long way round for a week.",
    },
    "advisor-send": {
        label: "Send message", order: 40,
        text: "Send to the person named above, or press Enter on desktop. A reply can update Projects, but you decide which proposed orders to queue.",
    },
    "advisor-mic": {
        label: "Speak your question",
        text: "With the box empty, start the microphone and speak. Three seconds of silence sends your message automatically.",
    },
    "advisor-stop": {
        label: "Stop listening",
        text: "Stop the microphone before it sends. Check the words in the box before you continue.",
    },
    "advisor-download": {
        label: "Download and listen",
        text: "Download speech recognition for this language to your device. Listening starts when the download finishes.",
    },
    "advisor-mic-cancel": {
        label: "Cancel download",
        text: "Dismiss the offer to download speech recognition. You can still type your question.",
    },

    "advisor-chief": {
        label: "Chief advisor",
        text: "Return to your main conversation. Ask for a briefing that draws together government records and recent events.",
    },
    "advisor-contact": {
        label: "Open conversation",
        text: "Read your exchanges with this person. Check the role beside their name before asking for advice.",
    },
    "advisor-edit-chief": {
        label: "Edit chief advisor",
        text: "Change the name, title or outlook of your main advisor. Give them a reason to disagree with you.",
    },
    "advisor-edit": {
        label: "Edit contact",
        text: "Review this person's role and principles. Their existing conversation stays with them.",
    },
    "advisor-type": {
        label: "Recipient type",
        text: "Choose a minister or someone who sees only public events and their own conversation. Pick the role before you start talking.",
    },
    "advisor-office": {
        label: "Link to an office",
        text: "Choose a serving official or create an independent contact. If an official leaves office, their successor does not inherit this chat.",
    },
    "advisor-name": {
        label: "Name",
        text: "Enter the name you want to see in the list. A linked official keeps the name on their record.",
    },
    "advisor-title": {
        label: "Position",
        text: "Give this person a job that explains why you seek their opinion.",
        example: "Captain of the south bank ferry",
    },
    "advisor-personality": {
        label: "Principles",
        text: "Describe what this person values and where they might push back.",
        example: "Knows the river by heart. Refuses to carry passengers after dark.",
    },
    "advisor-save": {
        label: "Save profile",
        text: "Keep the details you entered for this person. Both a name and a position are required.",
    },
    "advisor-cancel-contact": {
        label: "Cancel changes",
        text: "Close the form and discard your unsaved changes to this profile.",
    },
    "advisor-reset": {
        label: "Restore scenario defaults",
        text: "Replace your custom chief advisor profile with the one the scenario provides.",
    },
    "advisor-retire": {
        label: "Retire contact",
        text: "Review the choice to move this person out of the active list. You get a chance to confirm.",
    },
    "advisor-retire-cancel": {
        label: "Keep contact",
        text: "Leave this person on the active list and dismiss the retirement question.",
    },
    "advisor-retire-confirm": {
        label: "Confirm retirement",
        text: "Move this person to retired contacts now. Their personality and conversation stay available.",
    },
    "advisor-archived": {
        label: "Retired contacts",
        text: "Show or hide the people you retired. Open an old exchange to check what someone once told you.",
    },
    "advisor-restore": {
        label: "Restore contact",
        text: "Bring this person back to the active list with their conversation intact.",
    },

    "advisor-paper": {
        label: "Read a report",
        text: "Unfold the report to see the details, then put it away to keep reading the conversation.",
    },
    "advisor-earlier": {
        label: "Earlier messages",
        text: "Show older exchanges in this conversation. Check what you agreed before asking a follow-up.",
    },
    "advisor-chart": {
        label: "Chart values",
        text: "Expand the figures behind the chart to compare exact amounts.",
    },
    "advisor-projects": {
        label: "Open Projects",
        text: "Check the work the advisor recorded on your board. Look for missing steps before you give another order.",
    },
    "advisor-retry-projects": {
        label: "Recover project updates",
        text: "Replace the draft in the message box with a request for the missing updates. Review it before sending.",
    },
    "advisor-excerpt": {
        label: "Show excerpt",
        text: "Inspect the part of the reply that failed to update the project board.",
    },
    "advisor-actions": {
        label: "Open Actions",
        text: "Check the live queue and results. An older suggestion in chat may already have changed or taken effect.",
    },
    "advisor-discuss": {
        label: "Discuss the proposal",
        text: "If this order is queued, discussing it takes it out of the queue first. Edit the follow-up question before sending it.",
        example: "Can we run a single ferry at first and add a second on market day?",
    },
    "advisor-cancel": {
        label: "Cancel order",
        text: "Take this order out of the queue before time advances. The suggestion stays in the conversation.",
    },
    "advisor-proceed": {
        label: "Queue this order",
        text: "Add the proposal to Actions. It takes effect when you advance time and the game resolves the order.",
    },
    "advisor-update": {
        label: "Change queued order",
        text: "Apply the proposed edit to the order already in Actions. Check its new terms before advancing time.",
    },
    "advisor-remove": {
        label: "Remove queued order",
        text: "Approve the advisor's suggestion to withdraw an order. It leaves the queue now.",
    },
    "advisor-draft": {
        label: "Review diplomatic draft",
        text: "Open the proposed letter in Diplomacy. Check its recipient and any earlier delivery before you send it there.",
    },
    "advisor-place": {
        label: "Place deployment",
        text: "Put a pending unit on the map and queue its deployment. The next simulation decides the outcome.",
    },
    "advisor-institution": {
        label: "Act on a recommendation",
        text: "Review the institution and terms first. This submits the displayed move for the institution to process under its rules.",
    },

    "advisor-retry": {
        label: "Try again",
        text: "Send the failed request again. This uses another model request.",
    },
    "advisor-details": {
        label: "Error details",
        text: "Expand the technical explanation to see what interrupted the reply.",
    },
    "advisor-report": {
        label: "Bug report",
        text: "Copy diagnostic information or save a log if logging is on. Check for private details before you share it.",
    },
    "advisor-resize": {
        label: "Resize Advisor",
        text: "Drag this edge to leave more room for the map or the conversation. With the edge selected, use the left and right arrows for small adjustments.",
    },
    "advisor-clear": {
        label: "Clear chat",
        text: "Ask to erase this conversation. Check the name above before you confirm.",
    },
    "advisor-confirm-clear": {
        label: "Confirm clearing",
        text: "Erase this person's messages and notices now. Other conversations stay intact.",
    },
};
