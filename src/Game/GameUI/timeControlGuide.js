/*! Orbis — choosing how far to go and reading what happened, AGPL-3.0-or-later (see LICENSE). */
// Only the short route has an order. All other controls can be explored
// when they appear, including recovery choices and the two return steps.
const skip = {
    "time-few-hours": {
        label: "A few hours",
        text: "Stay close to the action. This selects the next part of the day, or tomorrow morning if it’s already night.",
        example: "Try a morning shift at the bakery and see how it went before making afternoon plans.",
        challenge: "Which choice gives you the shortest scene before you decide what to do next?",
        order: 10,
    },
    "time-six-hours": {
        label: "6 hours",
        text: "Give an urgent order a few hours to play out. This counts as a round even though the date stays the same.",
        example: "Have the road crews check the bridge before you decide whether to reopen it.",
        challenge: "A flood is rising. Which preset lets you check back on the same date?",
        order: 10,
    },
    "time-day": {
        label: "1 day",
        text: "Select tomorrow as the next stop. Check the date on the button and change your choice any time before starting.",
        order: 20,
    },
    "time-three-days": {
        label: "3 days",
        text: "Give a short job a few days. If you need to intervene tomorrow, choose a shorter round.",
    },
    "time-week": {
        label: "1 week",
        text: "Aim for the same weekday next week. Check for appointments or deadlines you might pass along the way.",
    },
    "time-month": {
        label: "1 month",
        text: "Plan for 30 days. That can land you on a different day of the month, so check the date below.",
    },
    "time-three-months": {
        label: "3 months",
        text: "Give a longer effort 90 days. You may miss the chance to react to a setback halfway through.",
    },
    "time-six-months": {
        label: "6 months",
        text: "Look 180 days ahead. Check the end date if a change of season matters to your plans.",
    },
    "time-year": {
        label: "1 year",
        text: "See how much changes over 365 days. Choose a shorter stretch if you want to make decisions along the way.",
    },
    "time-needed": {
        label: "Until something needs me",
        text: "Go a week at a time, up to four weeks. Your days can pause early when someone is waiting or you face a choice.",
    },
    "time-auto": {
        label: "Auto-jump",
        text: "Let the AI choose when to stop. Pick a fixed duration instead if you need to act before a deadline.",
    },
    "time-amount": {
        label: "Custom duration",
        text: "Choose a unit and type how long to wait. Check the end date before pressing Enter, which starts the round immediately.",
        example: "A meeting is ten days away. Choose days and type 9 to leave a day to prepare.",
    },
    "time-unit": {
        label: "Unit of time",
        text: "Set what the number means. A week counts as 7 days, a month as 30 and a year as 365.",
    },
    "time-start-life": {
        label: "Let time pass",
        text: "This starts the round. A draft left in Actions counts as a plan if there’s room, so clear unfinished ideas first.",
        example: "After the shift, check My days for what happened and Results for how your plan turned out.",
        challenge: "Your plan is ready and you’ve picked a duration. What starts the round?",
        order: 30,
    },
    "time-start-country": {
        label: "Let time pass",
        text: "This starts the round and the world responds. Check Queued actions first, because a draft left in the writing box stays behind.",
        example: "Watch Events for the bridge inspection, then check Results to see whether the crews carried out your order.",
        challenge: "The crews have their orders and you’ve picked a duration. What starts the round?",
        order: 30,
    },
    "time-orders": {
        label: "Review orders",
        text: "Open Actions to check your queue or finish the draft. Only queued orders go with the next turn.",
    },
    "time-schedule": {
        label: "Review dates",
        text: "See meetings and deadlines for the selected interval. Change the duration to check which dates it covers.",
    },
    "time-undo": {
        label: "Undo last turn",
        text: "Go straight back to the save from before the last turn. This discards later changes, so use Events / Timeline if you just want to reread a page.",
    },
    "time-cancel": {
        label: "Cancel",
        text: "Ask the game to stop the work in progress. Requests already sent may still count toward your limit.",
    },
    "time-agent": {
        label: "Open the Agent folder",
        text: "Open the workspace for your agent. Run /answer there to handle the waiting request.",
    },
    "time-pass-on": {
        label: "Use API key",
        text: "Pass the waiting request to the next configured provider. It may use your request allowance or paid credit.",
    },
    "time-retry": {
        label: "Retry the failed part",
        text: "Try the missing work again while keeping what succeeded. Your turn is waiting, so you can fix the connection first.",
    },
    "time-unchecked": {
        label: "Continue without them",
        text: "Accept the turn with the failed checks missing. The map, reports or projects may disagree with what you read.",
    },
    "time-retry-all": {
        label: "Retry the whole skip",
        text: "Replace the waiting turn with a fresh attempt from the start. It uses more requests and the story can change.",
    },
    "time-keep": {
        label: "Keep it and move on",
        text: "Accept the turn as it stands. Some events may be missing and some orders may have no result.",
    },
    "time-cancel-retry": {
        label: "Cancel retry",
        text: "Stop this attempt. The turn stays on hold so you can retry later.",
    },
    "time-discard": {
        label: "Discard the turn",
        text: "Throw away the unfinished turn and stay on the old date. To try a shorter skip, pick a new duration afterwards.",
    },
    "time-apply-parked": {
        label: "Apply the time skip",
        text: "Save the round that finished while you were in another game. You can use its results without asking the model to write it again.",
    },
    "time-discard-parked": {
        label: "Discard the time skip",
        text: "Throw away the result that finished while you were away. The campaign stays where it was.",
    },
    "time-speed": {
        label: "Yes, speed up turns",
        text: "Switch to the suggested way for this model to answer. You can change it back in Settings under AI.",
    },
    "time-no-speed": {
        label: "No thanks",
        text: "Dismiss the suggestion and keep the current way the model answers.",
    },
    "time-resume": {
        label: "Return to the scene",
        text: "Pick up the scene where you left it. Finish it or set it aside before you advance time.",
    },
};

const history = {
    "time-mine": {
        label: "My days",
        text: "Read what your character did this round. On pages with Step in, you can speak or act before moving on.",
        example: "The baker offers you another shift. Step in to ask about the pay.",
        challenge: "Where would you look for the baker’s reply in your own story?",
        order: 10,
    },
    "time-world": {
        label: "The world",
        text: "See what happened beyond your own day. A new curfew or a closed road could change tomorrow’s plans.",
    },
    "time-stories": {
        label: "Stories",
        text: "Read the full account of an event this round. Check the date, places and any documents before you decide what to do.",
        example: "The bridge reopened, but can trucks cross? Read the report before sending supplies.",
        order: 10,
    },
    "time-headlines": {
        label: "Headlines",
        text: "Scan the titles and dates you’ve reached. Pick one to read its full story without advancing the round.",
        challenge: "Which tab lets you skim the titles to find a report quickly?",
    },
    "time-long": {
        label: "Long stories",
        text: "See how separate events fit together. Look for the question still hanging over a crisis and whether it is easing or getting worse.",
    },
    "time-read": {
        label: "Read an event",
        text: "Pick a title to open the report. The up and down arrow keys move through the list.",
    },
    "time-filter": {
        label: "Filter by subject",
        text: "Narrow the events you’ve reached to one subject. Choose All subjects to bring the others back.",
    },
    "time-next": {
        label: "Next event",
        text: "Reveal one more event and see what changes on the map. Go one at a time if you may want to stop the round early.",
        challenge: "Which button reveals just one more report and keeps the rest hidden?",
        order: 20,
    },
    "time-intervene": {
        label: "End round here",
        text: "Check what you would give up by stopping at this event. You can review the date and number of unseen events before deciding.",
        example: "A second flood hits. Stop here if you want to give new orders before the rest of the week unfolds.",
        order: 30,
    },
    "time-reveal": {
        label: "Show all events",
        text: "Reveal the rest of this round in one go. You give up the chance to stop partway through.",
    },
    "time-stop": {
        label: "Stop here",
        text: "Confirm the new end date. The events you saw stand and the unseen ones never happen.",
    },
    "time-keep-going": {
        label: "Keep going",
        text: "Close the question and keep the round intact. You can still read the remaining events one by one.",
    },
    "time-first": {
        label: "Your first report",
        text: "Reports appear here after you run a round. Open Time beside the date, choose a short duration and select Let time pass.",
        example: "Queue a bridge inspection first. Come back here to see what the crews found.",
        order: 10,
    },
    "time-empty": {
        label: "No events here",
        text: "Try All subjects if a filter is active. For earlier rounds, open Events / Timeline in Tools.",
    },
    "time-live": {
        label: "Show live events",
        text: "Watch reports arrive while the round is still running. A draft can change or drop out before the final record.",
    },
    "time-progress": {
        label: "Show progress",
        text: "Switch back to the current task and elapsed time. The round keeps running.",
    },
    "time-document": {
        label: "Read the document",
        text: "Unfold the attached document. Its heading tells you whether the public can read it or only your government can.",
    },
    "time-replay": {
        label: "Watch it on the map",
        text: "Replay the reported strike to see the route and target. This issues no new orders.",
    },
    "time-map-link": {
        label: "Find on the map",
        text: "Move the map to the place named in the report. Check the route before deciding where to send help.",
    },
    "time-map-changes": {
        label: "Map changes",
        text: "Expand the list to check what actually moved or changed hands. Select it again to fold the list away.",
    },
    "time-filed": {
        label: "Events kept off the timeline",
        text: "Read the drafts that didn’t make the final record and why. These events don’t count as having happened.",
    },
    "time-receipt": {
        label: "What the engine changed",
        text: "Check which details the game revised or left out. Start here if a report describes a change you can’t find on the map.",
    },
    "time-thread-event": {
        label: "Read this event",
        text: "Open the report behind this part of a longer story. Earlier rounds open in the timeline.",
    },
    "time-thread-expand": {
        label: "Earlier events",
        text: "Expand the story to see more of its history. Choose Show fewer events to return to the latest developments.",
    },
    "time-enter-moment": {
        label: "Step into this moment",
        text: "Ask to play the event as a scene. If the outcome is already settled, you can respond to the consequences.",
    },
    "time-play": {
        label: "Play it out",
        text: "Enter the scene to shape the record yourself. If you advance time first, the offer expires.",
    },
    "time-pass": {
        label: "Let it pass",
        text: "Decline the scene and leave the event as recorded. This uses no AI request.",
    },
    "time-decide": {
        label: "Choose an answer",
        text: "Check the effects shown with each answer before choosing. Your choice takes effect immediately, and leaving it unanswered when time passes costs stability.",
    },
    "time-log": {
        label: "Turn details",
        text: "Copy the details or save a log if diagnostics are on. Check it for private game text and model replies before sharing it.",
    },
    "time-rollback": {
        label: "Rollback turn",
        text: "Restore the game to just before this turn, losing the changes since then. Check your AI settings before trying again.",
    },
};

const viewer = {
    "time-round": {
        label: "Round number",
        text: "Select a numbered circle for the actions you gave on that date. Two rounds can share a date.",
        challenge: "Which circle shows the orders or plans you gave before time passed?",
        order: 10,
    },
    "time-interval": {
        label: "Events between rounds",
        text: "A small circle counts the events between two rounds. Open Current events to reveal any reports you have yet to read.",
        challenge: "Where can you read what happened between two rounds?",
        order: 20,
    },
    "time-earlier": {
        label: "Earlier in the timeline",
        text: "Move one place back along the record. Your current game stays where it is.",
    },
    "time-later": {
        label: "Later in the timeline",
        text: "Move one place toward the present. With a circle selected, use the left and right arrows to browse.",
    },
    "time-compare": {
        label: "What changed",
        text: "Compare actions, stats, chats and events across these rounds. Reveal the remaining events to see the full comparison.",
        order: 30,
    },
    "time-back": {
        label: "Back to events",
        text: "Close the comparison and reread the events from the selected interval.",
    },
    "time-return": {
        label: "Return to this round",
        text: "Compare Now with After return to see what you would lose or get back. You need a full save for that round, and nothing changes until you confirm.",
        order: 30,
    },
    "time-branch": {
        label: "Play from here in a copy",
        text: "Try another choice without losing your later rounds. First you’ll see where the copy would start and how it differs from your game now.",
        order: 31,
    },
    "time-branch-name": {
        label: "Copy name",
        text: "Give this path a name you’ll recognize in Games. If the name is taken, Orbis adds a number.",
    },
    "time-branch-confirm": {
        label: "Create and play",
        text: "Open a separate game at this round, with its earlier history. Play either game from Games. Each keeps its own future.",
    },
    "time-branch-cancel": {
        label: "Cancel",
        text: "Close the preview without creating a copy. You can still browse the timeline.",
    },
    "time-stay": {
        label: "Cancel",
        text: "Keep the game as it is and close the return preview. You can keep browsing the old round.",
    },
    "time-confirm": {
        label: "Confirm return",
        text: "Restore the entire game to just before you advanced time in that round. You lose every later change, including actions, stats and conversations.",
    },
    "time-recompare": {
        label: "Try again",
        text: "Read the saved rounds again to rebuild the comparison. This won’t restore a round.",
    },
    "time-current": {
        label: "Current events",
        text: "Leave the archive and open the latest round. You can reveal unread reports there or follow a round in progress.",
    },
};

export const timePanels = {
    skip, history, viewer,
};
export const timeControlGuide = Object.assign({}, ...Object.values(timePanels));
