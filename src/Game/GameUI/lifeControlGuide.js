/*! Orbis — a guide to playing a person, AGPL-3.0-or-later (see LICENSE). */
// Only the short guided path has an order. The other hints are available
// when players want to explore an individual control.
import { editGuide } from "./queuedEditGuide.js";

const queued = {
    "life-plan-approach": { label: "Plan approach", text: "Choose how much to risk on this plan. Everyday actions and practice stay the same." },
    "life-edit-queued": editGuide.edit,
    "life-queued-text": editGuide.text,
    "life-save-queued": editGuide.save,
    "life-cancel-queued": editGuide.cancel,
};

const sheet = {
    // Your sheet
    "life-sheet-life": {
        label: "Overview",
        text: "Check your health, mood, location and recent changes before making plans.",
        example: "A fever can turn a dawn shift into a long day.",
        order: 10,
    },
    "life-sheet-money": {
        label: "Inventory",
        text: "Check your possessions, cash and monthly budget.",
        example: "One unpaid trial shift might be fine. Can you afford a second?",
        order: 20,
        challenge: "Rent is due tomorrow. Where can you check how much cash you have left?",
    },
    "life-sheet-people": {
        label: "People",
        text: "See who you know, how they feel about you and who needs an answer. Pick someone to talk to or plan an outing with.",
        example: "A friend who works at the bakery could introduce you.",
        order: 30,
        challenge: "Which tab lets you pick a friend to go somewhere with?",
    },
    "life-sheet-skills": {
        label: "Skills",
        text: "Open a skill to see your level and choose how often to practise. Under Custom skills you can start learning something new.",
        example: "Try bread making. A morning shift gives you a reason to practise.",
        order: 40,
    },
    "life-sheet-attributes": { label: "Attributes", text: "Choose how often to practise each general ability." },
    "life-sheet-knowledge": { label: "Knowledge", text: "Review what you know and what remains unknown." },
    "life-sheet-background": { label: "Backstory", text: "Open a passage to edit it or see who knows it." },
    "life-sheet-rules": { label: "Rules", text: "Choose a story style and review your rules and records." },
    "life-review-records": { label: "Review rules and records", text: "Open Rules to correct your records." },
    "life-search-story": { label: "Search your background", text: "Search passage titles and text." },
    "life-location": { label: "Show on the map", text: "Centre the map on your current location. Your character stays where they are." },
    "life-profile": { label: "See your profile", text: "Open your public Rostra profile. Use Talk for anything you only want one person to hear." },
    "life-confirm-result": { label: "Confirm result", text: "Copy this result from the diary to your character sheet. Check that the event really settled it before confirming." },
    "life-older-contacts": { label: "Older contacts", text: "Open Conversations and search for a person from earlier in your life. You can still read a conversation if the person is unreachable." },
    "life-weekly": { label: "See weekly meetings", text: "Open Schedule to see regular appointments, including the day, place and company." },
    "life-start-talk": { label: "Contact this person", text: "Open your conversation to answer a request, speak nearby or write to someone far away. You choose what to send." },
    "life-outing": {
        label: "Plan an outing",
        text: "Start a plan with this person’s name already in the box. Add a destination and what you hope to do there.",
        example: "Go with my friend to the mill to ask about cheaper flour.",
    },
};

const identity = {
    "life-identity": { label: "Who you are", text: "Open Myself to check the background, relationships and abilities you start with." },
    "life-show-identity": { label: "Your starting life", text: "Expand the details the storyteller chose for you. You can still change the opening before time passes." },
};

const edit = {
    "life-edit-character": { label: "Change your starting life", text: "Open your original description for editing. Rewriting it can change the people and circumstances you start with." },
    "life-starting-story": {
        label: "Who you are",
        text: "Write the essentials the storyteller should use to create your starting life.",
        example: "I deliver flour for my aunt. I hope to run my own bakery one day.",
    },
    "life-rewrite": { label: "Write your life again", text: "Ask the storyteller to create your opening from this description. A successful rewrite replaces your starting life." },
};

const actions = {
    // Plans and promises
    "life-actions": { label: "Plans", text: "Plan what to try next. You can have up to four plans ready for a round." },
    "life-personal-goal": { label: "Medium-term goal", text: "Choose something to work toward. Your character can take small steps in free moments." },
    "life-routine": { label: "My routine", text: "Describe your usual activities once. They take no plan slots. Pause your routine to set it aside without losing your words." },
    "life-write": {
        label: "Write a plan",
        text: "Say what you try, where you go and who is involved. Put directions for the storyteller in braces.",
        example: "I knock on the bakery door before dawn and ask for a shift. {Stop when the baker answers.}",
        order: 10,
        challenge: "Where can you type your own idea for getting a job?",
    },
    "life-submit": {
        label: "Add plan",
        text: "Save what you wrote and clear the box for another plan. The clock stays still until you start the round.",
        example: "Add a second plan to ask about pay before accepting the job.",
        order: 20,
        challenge: "Your idea is ready. Which button saves it so you can write a second one?",
    },
    "life-plan-time": {
        label: "Let time pass",
        text: "Open the time chooser to review your plans and pick a duration. A draft left in the box counts too.",
        example: "Clear an unfinished idea before you start the round.",
        order: 30,
    },
    "life-going": {
        label: "Schedule",
        text: "Check requests, promises, longer pursuits and regular meetings. Discuss a weekly meeting with the person involved to change it.",
        example: "Look here for that Monday lesson after the baker agrees.",
        order: 40,
    },
    "life-results": { label: "Results", text: "Revisit plans by month. Open an entry to see what worked, what changed and what still needs attention." },
    "life-remove": { label: "Remove a plan", text: "Take this plan off the list before the round begins. Copy any wording you want to reuse first." },
    "life-open-scene": { label: "Step into your first scene", text: "Open the first page of your life. Respond there to play out the moment before deciding how to spend the day." },
    "life-plan-help": { label: "How to write a plan", text: "Expand a short example of how to write an action and give the storyteller a separate instruction." },
    "life-plan-ideas": { label: "Ask for ideas", text: "Ask the storyteller for possible next moves. Choose one to edit before you commit to it." },
    "life-choose-plan": { label: "Use this idea", text: "Put this suggestion in your plan box. If you already wrote something, choose which draft to keep." },
    "life-vote": { label: "Your vote", text: "Choose the party you support in the upcoming election. This is your personal vote." },
    "life-plan-link": { label: "Plan your next move", text: "Return to Actions to review what you already planned or write a new plan." },
};

const going = {
    "life-open-talk": { label: "Open conversations", text: "Pick someone to talk to. Agree on a name, a day and a place if you want to meet regularly." },
    "life-discuss-meeting": {
        label: "Discuss meeting",
        text: "Talk to the person who arranged this meeting. Mention it by name and agree on a new day or an end to the arrangement.",
        example: "Can we move our Bread Club meeting to Thursday mornings?",
    },
    "life-break-promise": { label: "Do not keep it", text: "Mark this dated promise as one you intend to miss. You can change your mind before time passes." },
    "life-restore-promise": { label: "Keep it after all", text: "Restore a dated promise you had decided to miss. Check the date so you can plan around it." },
    "life-drop-agreement": { label: "Let it drop", text: "Remove this undated agreement from your list. Talk to the person again to make another arrangement." },
    "life-abandon": { label: "Give it up", text: "Remove this pursuit from your ongoing plans. Check the progress shown here before you drop it." },
};

const skip = {
    "life-adjust-plans": { label: "Review your plans", text: "Return to Actions to write or change what you will do. Time stays still while you edit." },
};

const reminders = {
    "life-answer": { label: "Answer a request", text: "Open the conversation with the person who asked. You can ask a question before agreeing to anything." },
    "life-plan-reminder": { label: "Plan it", text: "Turn a reminder into an editable draft. Check the date and add how you plan to follow through." },
    "life-all-reminders": { label: "All open matters", text: "Open the Schedule tab to see all your requests and commitments." },
    "life-review-reminders": { label: "Check what is due", text: "Go back to Actions to review commitments that could fall inside this time skip." },
    "life-keep-draft": { label: "Keep my draft", text: "Dismiss the suggestion and keep the words you already wrote." },
    "life-replace-draft": { label: "Replace draft", text: "Put the suggested wording in the box in place of your draft. You can edit it before sending." },
};

const chat = {
    // Talk
    "life-contact": {
        label: "Choose a person",
        text: "Open a conversation to read it or start a new one. Talking takes no game time, and people can remember what you say.",
        example: "Try asking the baker who else needs a hand this week.",
        order: 10,
        challenge: "Where do you choose whose conversation to open?",
    },
    "life-pin-contact": { label: "Pin contact", text: "Keep this person at the top of Conversations, even if you have not talked for a while. Choose the pin again to remove it." },
    "life-message": {
        label: "Write a message",
        text: "Speak in your own words. Put actions between asterisks and include a name, weekday and place for a regular meeting.",
        example: "*I tie my apron.* Can we meet here every Monday for a bread lesson?",
        order: 20,
        challenge: "Where would you type a private invitation?",
    },
    "life-send": {
        label: "Send message",
        text: "Send your words to this person and wait for a reply. Check Actions → Schedule for any meeting you settle.",
        example: "You can send with Enter or start a new line with Shift+Enter.",
        order: 30,
    },
    "life-suggest-message": { label: "Suggest what to say", text: "Ask for lines that fit this conversation. You choose whether to use or edit one." },
    "life-choose-reply": { label: "Try this reply", text: "Copy the line into your message box to edit. The other person only hears it when you send." },
    "life-restart-talk": { label: "Restart today’s talk", text: "Confirm to forget this conversation from your first message today, including agreements you made in it. Money already exchanged stays where it is." },
    "life-search-contacts": {
        label: "Find a person",
        text: "Type a name or relationship to search current and older contacts.",
        example: "Try a role such as neighbour or teacher.",
    },
    "life-waiting": { label: "Waiting for you", text: "Show only people who asked for an answer. Choose it again to clear this filter." },
    "life-show-everyone": {
        label: "Show everyone",
        text: "Clear your search and the request filter to see the whole list again.",
        order: 10,
    },
    "life-read-days": {
        label: "Read my days",
        text: "Look through your diary for a scene where you can meet someone. Use Step in when it appears.",
        order: 10,
    },
    "life-meet-people": {
        label: "Meet someone",
        text: "Open Actions and make a plan that brings you into contact with someone.",
        example: "I visit the market and ask the bread seller who is hiring.",
        order: 20,
    },
    "life-back-to-chats": { label: "Back to conversations", text: "Return to your contacts. Your draft stays with this person while you browse the other conversations." },
};

const history = {
    "life-recap-plan": { label: "Add a plan from the recap", text: "Queue this suggestion for the next round. Your draft stays in place." },
    // Scenes and pages
    "life-step-in": {
        label: "Step in",
        text: "Speak or act as your character. Write your own response or edit a suggestion. On an earlier page, confirm before replacing later events.",
        example: "The baker just offered a trial. You can ask how long it lasts.",
        order: 20,
        challenge: "The baker is about to walk away. Which button lets you speak in this scene?",
    },
    "life-scene-draft": {
        label: "Your next line",
        text: "Write one thing to say or do here. Use asterisks for an action and Shift+Enter for a new line.",
        example: "*I lift the sack onto the counter.* Where should I put the rest?",
        order: 20,
    },
    "life-go-on": {
        label: "Go on",
        text: "Send your line to see how the scene responds. If a rewind warning is showing, later pages will be taken back.",
        order: 25,
        challenge: "Your line is ready. Which button lets the others respond to it?",
    },
    "life-end-scene": {
        label: "What do you do next?",
        text: "Finish this scene and open Actions to write your plans. Time stays still until you choose to let it pass.",
        order: 30,
        challenge: "You’ve said goodbye. How do you close this scene without adding another line?",
    },
    "life-scene-idea": { label: "Try a scene idea", text: "Put this idea into the scene box. Edit it or send it as written when you are ready." },
    "life-continue-page": { label: "Simulate", text: "Write a new event after this one. On an earlier page, confirm before replacing later events." },
    "life-ask-to-see": {
        label: "Simulate another event",
        text: "Let the storyteller continue, with an optional suggestion about what happens around you. Choose Step in to act or speak yourself.",
        example: "Find out who bought the last loaf.",
    },
    "life-wish": { label: "Direct the next page", text: "Suggest what happens around you or leave this blank. Press Enter or choose Simulate to continue." },
    "life-retract-line": { label: "Take back a line", text: "Confirm to undo your line and everything that followed it. You can then try another response." },
    "life-retract-page": { label: "Take this event back", text: "Confirm to remove this added page and everything that followed it." },
    "life-rewind-page": { label: "Go back to this moment", text: "Confirm to return to this point and discard what happened afterwards. Use the page arrows if you only want to reread." },
    "life-write-back": { label: "Write back", text: "Open a conversation with the person who sent this news. You can read the exchange before answering." },
    "life-previous-page": { label: "Previous page", text: "Reread the preceding page in this round without undoing what happened." },
    "life-last-page": { label: "Skip to the end", text: "Jump to the last page of this round. The pages you passed are still there to read." },
    "life-next-page": {
        label: "Next page",
        text: "Read the next page already written for this round. Turning the page does not advance time.",
        order: 40,
    },
    "life-next-plan": {
        label: "Plan what comes next",
        text: "Open Actions to decide how to follow up on this round. You can write a plan before starting the clock.",
        order: 40,
    },
};

const skills = {
    // Skills
    "life-skill-level": { label: "Starting level", text: "Set your starting ability from 0 to 100. A score around 70 means you could earn a living from it." },
    "life-skill-name": {
        label: "Name a skill",
        text: "Give this starting skill a specific name so you know when it applies.",
        example: "Try pastry making or bookkeeping.",
    },
    "life-remove-skill": { label: "Remove this skill", text: "Drop this custom skill from your starting list. Save the edited list to keep the change." },
    "life-add-skill": { label: "Add a starting skill", text: "Create a row for another ability you already have. Name it and adjust its starting level." },
    "life-save-skills": { label: "Keep these", text: "Save the starting levels and named skills you chose. Check the names before saving." },
    "life-cancel-skills": { label: "Cancel skill changes", text: "Close the editor and discard your unsaved skill changes." },
    "life-edit-skills": { label: "Edit starting skills", text: "Set the abilities you bring to the story. Once time passes, practise to build them up." },
    "life-skill-detail": { label: "Practise a skill", text: "Expand this skill to see what your level means and how often you train while time passes." },
    "life-practice-none": { label: "Not now", text: "Pause routine practice for this skill. You can still learn by using it in your plans." },
    "life-practice-some": { label: "Now and then", text: "Practise this skill occasionally as time passes. Choose this for something you are just trying out." },
    "life-practice-daily": { label: "Every day", text: "Make practice part of your daily routine. Check the skill after a few days to see how you did." },
    "life-practice-all": { label: "Day and night", text: "Focus on this skill at the cost of health and mood. Only one skill can have this much attention." },
    "life-learn-name": {
        label: "Begin to learn",
        text: "Name a skill you want to start from scratch.",
        example: "Try sourdough baking.",
    },
    "life-learn": { label: "Add this skill", text: "Start this new skill at zero with occasional practice. Open it to change how often you train." },

    // Background and rules
    "life-open-story": { label: "Write your background", text: "Open a space for facts about your past, family and secrets. Name anyone who already knows a secret." },
    "life-edit-story": { label: "Edit this passage", text: "Open this part of your background to correct the story or clarify who knows it." },
    "life-story-text": { label: "Edit the details", text: "Rewrite the passage and say who knows each secret. The changes take effect when you keep it." },
    "life-save-story": { label: "Keep this passage", text: "Save your revised background so the storyteller can use it in future scenes." },
    "life-cancel-story": { label: "Cancel changes", text: "Close the editor and leave the original passage in place." },
    "life-remove-story": { label: "Take this passage out", text: "Remove this passage from your background. Earlier scenes may still mention it." },
    "life-new-story": {
        label: "Add to your story",
        text: "Write a detail that can matter later, including who knows it.",
        example: "My aunt alone knows I sold my watch to pay the rent.",
    },
    "life-add-story": { label: "Add this passage", text: "Ask the storyteller to read and save these details. Check the passage afterwards to see who knows it." },
    "life-close-story": { label: "Cancel new passage", text: "Close the writing box without adding a passage to your background." },
    "life-style": { label: "Story style", text: "Choose the tone of future pages for this life. Your plans, appointments and past events stay the same." },
    "life-open-rule": { label: "Add a rule", text: "Open a box for instructions you want the storyteller to follow throughout this game." },
    "life-new-rule": {
        label: "Write a rule",
        text: "Write one instruction per line. Ask for a list or count to track something as the story unfolds.",
        example: "Keep a list of customers who still owe me money.",
    },
    "life-add-rule": { label: "Add your rules", text: "Save these instructions for future events and conversations. Check how the storyteller recorded each one." },
    "life-close-rule": { label: "Cancel new rule", text: "Close the box without adding the new instructions." },
    "life-edit-rule": { label: "Change a rule", text: "Open the instruction and any record it keeps so you can correct them." },
    "life-rule-text": { label: "Your rule", text: "Edit what the storyteller should remember to do in future scenes." },
    "life-rule-record": { label: "What is written down", text: "Correct the current list or count that goes with this rule." },
    "life-save-rule": { label: "Keep this rule", text: "Save the revised instruction and any changes to its record." },
    "life-cancel-rule": { label: "Cancel rule changes", text: "Discard your edits and keep the existing instruction and record." },
    "life-remove-rule": { label: "Take this rule out", text: "Remove the instruction and its record. Copy any details you still need before you do." },
};

export const lifePanels = {
    me: { ...sheet, ...edit, ...skills }, actions: { ...queued, ...identity, ...actions, ...reminders }, going, skip, chat, history,
};
export const lifeControlGuide = Object.assign({}, ...Object.values(lifePanels));
