# What to do next

Only what is **not built yet**. What is built is told in [README.md](README.md), [docs/playing-a-person.md](docs/playing-a-person.md) and the commits; the last changes, with their numbers, in [docs/latest-changes.md](docs/latest-changes.md).

**How to use this file**

- Take one task. Each says why it is wanted, what the game does today and where, what we want, how one could do it, and when it is done.
- "How" is a proposal. What the player should feel ("Done when") is what counts.
- When a task lands, take it out of here, and write what was learned into its document. A part that is left stays as a smaller task.
- Every change a player notices needs its update notice ([docs/update-notices.md](docs/update-notices.md)).

**Open tasks**

### M1. Check the latest handoff before a character says who has an item

In the matched 90-day games, a person accepted the same links several times. The next question included a dated note about a new transfer on the last day with no supporting page that day. In the other game a friend handed over a pencil, then appeared to claim it in the final conversation. The pencil scene was available to the reply.

- Check the original scene date and both parties when updating an existing ownership fact. Trace the evidence through `personFacts.js`, `runtime/facts.js` and the witness notes used by `personTalk.js`. Keep a promise to lend something separate from a completed handoff. Keep temporary possession distinct from ownership.
- Done when asking about an item a month later keeps its last supported transfer date, recipient and owner straight. A recap must not create another transfer. Cover return, loan, gift, refusal and a witness who was absent. Try both local models on synthetic stories.

### M2. Keep a club name separate from its location and dialogue

The player explicitly named a club, but the saved label added the old meeting place. The move updated the correct weekly entry. In the resulting game the full label appeared on 11 routine pages, including all six of the later Friday scenes. The location had to follow the dialogue and the schedule at once.

- Check how `personTalk.js` extracts a name and how `runtime/week.js` updates the same meeting. In `personBest.js`, give the writer the meeting title as context without making characters announce it every time. Preserve a name that genuinely includes a place.
- Done when a player can name a group, move it and get a single correct timetable entry. Across several scenes, check the dates, location and variety of dialogue. Test separately a club whose actual name contains a place and two different groups with the same person.

### G1. Check a project's location across reports in the same round

In the 90-day government playthrough, the audit writer had the original city in its request but invented a different terminal site. A second writer kept the original city in the same round. The inconsistent audit reached the consequences request, which proposed a port at the other site. The saved world has the new planned port marker in the wrong region. The final advisor still answered with the correct original city.

- Compare the site of a linked order with the saved project and the same turn’s reports before applying map or building changes. Use existing project IDs, regions and dated decisions. A hearing in a second city or an explicitly approved relocation can be legitimate.
- Done when a test with two cities catches a silent relocation before consequences are written, permits a documented move or genuine multi-site plan, and keeps the public event, project and advisor consistent. Check the full saved state as well as the generated words.

### P1. Show who can learn about each story event

An author can name the people present, but an unrelated character can miss an event entirely. A test with two story points gave an uninvolved newcomer no public account of either. The opening request can also carry the next event’s private explanation before the player is meant to learn it. That is a prompt exposure risk. The test did not establish that the player saw the secret.

- In `LifeWorldEditor.jsx`, offer an optional public account and a preview for a participant, a friend and a stranger. Flag a pause with no eligible participant. Reuse the existing visibility rules in `lifeWorld.js`, `personJoins.js` and `personStory.js`.
- Keep unrevealed explanations out of the opening and fallback prompts in `gameplay.js` when the visible information is sufficient.
- Done when the editor can save and reopen the distinction, a participant gets their scene, a stranger sees only the public account on or after the date, and a private event stays private. Verify both prompts and the saved results in a fresh campaign.

### U1. Make Escape and focus predictable across panels

The map panel supports keyboard movement but has no shared Escape behavior. Conversations and Actions already use Escape for their own inner steps. Check the focused panel only after its current editor, menu or guide has handled the key. Use the existing focus restoration in `orbis/MapPanel.jsx` and the modal behavior in `orbis/Dialog.jsx`. A draft must survive.

Done when keyboard-only play can go from a conversation to its list and then to the map, cancel an order edit without closing Actions, and back out of difficulty without losing the new character. Check focus returns to the opener, no focus can move behind a modal and typing with an input method never dismisses a panel.

## Set aside

Decided against for now, so that nobody takes them up by mistake.

- **Five-minute target for a two-week local turn.** The original 35B took 536.7 seconds on a fresh start and 583.3 seconds in an established game with the country and world running. The target was missed. Even subtracting every page draft and vote left more than 300 seconds in both traces. Keep the quality and memory checks. Revisit the target if model throughput changes or a different way to generate the same amount of story proves faster.

- The built-in 2016 scenario ("Modern Day"): it has no alliances and no relations, and stays so. The 2026 one is the one that is cared for.
- The sign for money: "$" in every country is fine.
