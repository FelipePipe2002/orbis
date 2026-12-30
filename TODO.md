# What to do next

Only what is **not built yet**. What is built is told in [README.md](README.md), [docs/playing-a-person.md](docs/playing-a-person.md) and the commits; the last changes, with their numbers, in [docs/latest-changes.md](docs/latest-changes.md).

**How to use this file**

- Take one task. Each says why it is wanted, what the game does today and where, what we want, how one could do it, and when it is done.
- "How" is a proposal. What the player should feel ("Done when") is what counts.
- When a task lands, take it out of here, and write what was learned into its document. A part that is left stays as a smaller task.
- Every change a player notices needs its update notice ([docs/update-notices.md](docs/update-notices.md)).

**Open tasks**

### P2. Give non-playable characters an editable personality and calendar

Nell Calder's 1991 school campaign uses a preset with 52 named people. Only 24 have a playable start. The editor already lets an author add a person without making them playable, but the form leaves out much of the characterization in the imported records. A name and a role leave the model to guess how a teacher or classmate speaks and what they know.

- In `LifeWorldEditor.jsx` and `runtime/lifeEditor.js`, expose manner, voice, forms of address, aliases, dated public background, private knowledge, affiliation and absences for anyone in the cast. A boarding house, team or department should work without a playable start. Let an author preview what a stranger and a friend would know on a given date.
- Done when an author can create a non-playable teacher or teammate, export and reopen the preset, then meet them in two fresh games. Verify their voice, whereabouts, relationships and knowledge against the record. A private motive stays private and an absent person cannot walk into a scene.

Two separate failures appeared on 13 September. Neville worried about what his parents would say despite the scene prompt correctly identifying his grandmother as his guardian. His guardian is safe to mention, his private family history is not. Separately, the preset makes Harry a Seeker **and** best friends with Hermione on 10 September. His first flying lesson is on 12 September. Ron and Hermione's records start the friendship on 1 November, after the Halloween incident.

- In the editor, preview both sides of dated relationships and flag facts active before an event that establishes them. Separate the team and friendship milestones, point each at its own outcome and check a timeline where one does not happen. For dialogue, check public family, appearance and address against the active cast record even when the model received the right information. Test a character raised by a guardian without disclosing why.

On Halloween a second-year student served as a prefect, and McGonagall questioned whether an eleven-year-old was worth teaching. Let authors specify qualifications and minimum years for roles, plus characteristic responses to danger and misconduct. Compare a frightened pupil asking about an injured friend with the same pupil caught breaking a minor rule.

On 5 March 1992 a student from the following intake appeared with his camera. The preset names him in a future event but has no dated cast entry for him. Let authors add a minor character without creating a playable start. Offer an audit of future participants missing an arrival, affiliation or absence. Test that a photographer can work at the school in March without bringing next September's class along.

### P3. Check a character's opening against what the player actually chose

On 31 August 1991 Nell's mother picked up Nell's bicycle bell and claimed she needed it to keep a chain from slipping. The opening then made Nell promise to fetch it before offering the same promise as a response. The premise only established that Nell wanted to take something from home.

- Review opening notes, speaker attribution and suggested responses in `personChain.js` and `gameplay.js`. Keep an object's ownership and purpose with the right person. Leave an unanswered request open and suppress suggestions already carried out on the page.
- Done when a character can accept or refuse a parent's request on the first page and the next scene remembers that choice. Repeat with unrelated characters sharing a tool at work.

### P4. Carry introductions and invitations across the end of a scene

Nell and Neville exchanged names on the train. Only the person speaking at the end of the next page became a contact. That person then suggested sending an owl to the very hall where the conversation was taking place to arrange a study session that evening.

- Use the whole sequence when identifying a mutual introduction. Match a first name to the people present on that page if unambiguous. Let the player follow up with a classmate, colleague or neighbour they actually met. Keep people seen across the room out of the address book.
- Preserve the place, time and participants of a proposal through the answer. Distinguish an invitation accepted for tonight from a general intention to meet later. Check a shared room, a remote conversation and two people with the same first name. Verify both direct chat and the next scheduled action.

On 30 January Ron promised to meet Nell in the library “tomorrow” with a snack. The next page was 8 February. His promise was still in memory, with no indication of a meeting, cancellation or missed appointment. Include a single long advance crossing the date in this test.

### P5. Connect classroom scenes to what the student has actually learned

On 4 September Nell's match briefly turned silver with a correction to her wrist movement. That was an excellent first lesson. On 11 September the writer had her summoning a cushion from a lesson never shown or recorded, under a headline about a rusty hinge that never appeared. She was also handling a top racing broom in the school rack. The preset tracks broad skills but gives little guidance about when individual techniques or equipment become available.

- Let authors define optional lesson milestones, equipment access, teachers and assessment styles by stage. Track having seen, attempted and mastered a technique separately. Include the player's own partial successes in revision, practical exams and ordinary practice. Apply equally to a trade or a training course.
- Make the setting's limits apply to teachers' advice and outside practice. The pupil was asked to practise magic at home despite a holiday restriction. The right alternative might be a diagram or a supervised exercise before leaving. Check that a beginner, a graduate and a pupil with permission get different recommendations.
- Save a subject choice separately from skill level. On 10 April Nell chose Ancient Runes and Care of Magical Creatures. She already had progress in one of them, which does not prove enrollment. Check the signed choices against next year's timetable, supplies, available lessons and exams. Allow the player to change them at school with permission.
- Check the headline against the completed action. Test a failed exercise, an improved attempt, an advanced technique tried early and a different student with prior experience. Keep invention in the classroom without promoting every experiment to an established lesson.

On 1 June the preset explicitly supplied quills enchanted against cheating. The live page gave Nell a quill that wrote the right answer for her. Refusing the mark and rewriting the answer worked. Verify both the property of the exam equipment and the student's own performance before recording success. Try a proctored assessment and a practical in a different setting.

### P6. Verify that each exchange advances the scene and follows its ending

In the first flying lesson on 12 September, two challenges received the same taunt and warning with the ball moving a little higher each time. Walking away finally changed the situation. A later page reported both that the object was gone and that it had been recovered. The recorded outcome was a recovery.

- Compare new dialogue against what the speaker just said, and check the closing sentence against the resolved outcome. Preserve deliberate refusals. When a player tries a different tactic, show a reaction or consequence that fits it. Let a witness be mistaken without the narrator making mutually exclusive claims.
- Test a pursuit, a negotiation and a classroom incident with an object changing hands. Verify both taking an action and watching, then continue, advance, reload and ask a witness what happened.

In the examination the narration supplied a teacher's name which the original classroom page had left out. The first line of his reply was filtered even though he handled the paper. Keep an unnamed person under their existing description until properly identified. Compare the proposed exchange with the text the player actually sees before updating relationships or marking an answer complete.

### P7. Keep improvised details from granting access to a protected story location

The 13 September scenario establishes a locked door, a guard dog and a trapdoor. The writer added an iron key to the trapdoor directly to Nell's hand. The object and a temporary instruction to stand guard both reached long-term memory. Neither came from an earlier discovery, a character who had a key, or a player action.

- Give authors a way to mark important barriers, objects and access conditions. Check the outline, final page and lasting facts against them. Let the writer invent incidental objects. Require a source for an item that bypasses a barrier or changes a later plot point.
- Play a locked room and an unrelated restricted workplace. Verify that a genuine handover can open a route and that walking away or returning the item ends temporary access.

### P8. Keep ordinary scenes consistent with the calendar and recovery

A spectator scene placed a snowy Quidditch match on 15 September, ahead of the scheduled first match on 9 November. A practice page on 8 November referred back to chaos on the pitch. The day after Halloween a patient under strict visiting restrictions also appeared by the lake. Another student was still wearing a sling nearly two months after a school injury.

- In second year, “On Christmas morning” put a bedside visit on 19 December because the story scheduled the start of the break then. Resolve a named holiday using the preset's locale and school calendar, distinguish a particular day from a whole break, and respect that date before merging the plan into another event. Check an action during the break, one on the day and one before it.
- The 1993 leaving feast happened at school on the day the pupil's marker went home. The page itself was stamped London. Distinguish where an event took place before departure from the end-of-day map position. Check both sides of a journey on the same date and the two places after a reload.
- Give each scene the right stage of the term, weather, available venues and people on its own day. Keep future events out of the recent history used by routine writers. Distinguish a practice from a fixture and a hospital visit from discharge.
- Store dated restrictions and recovery where supported by the story. Compare one multi-week advance to several short ones. Neither route should introduce a future emergency, a spectator at a closed venue or a bedridden companion outside without explaining their return. Check a mundane workplace and a sports season too.

### M1. Check the latest handoff before a character says who has an item

In the matched 90-day games, a person accepted the same links several times. The next question included a dated note about a new transfer on the last day with no supporting page that day. In the other game a friend handed over a pencil, then appeared to claim it in the final conversation. The pencil scene was available to the reply.

In Nell's game on 1 September 1991 the train page ended with her bell under a prefect's trunk. The Sorting Hat immediately commented on the same bell in her pocket. The player supplied the missing retrieval in the next interaction. Check adjacent pages within a single advance too, including a change of location. Let the writer show a plausible retrieval or leave the object where it was.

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

On 15 February the game put the same injured student back in the hospital wing using a five-month-old statement. On the 18th he explicitly denied a fracture in chat. Compare the current condition used by the next scene to the latest reliable evidence. A minor injury need not become a lifetime diagnosis. A lasting condition should not disappear just because time passed.

### P9. Verify what happened in a scheduled event, separately from who saw it

On Christmas Day Harry looked into the mirror and saw only himself. On the 27th Nell revisited a bathroom instead of the empty classroom and still saw nothing. The world marked the mirror story complete as written, although the resolution never established the family encounter. At the next discovery, a book described a cure for death. A question to Hermione recovered the distinction between long life and resurrection.

- Let authors give an event a short list of outcomes, the names and places that must stay consistent and conditions under which things can change. Distinguish a player who missed something from an event that ran differently. Do not put the hidden explanation in a witness's diary.
- Check the same event from the view of a participant, a bystander and a character away for the holidays. Include one branch changed by the player. Verify the next visit, the world record and what a witness remembers. Keep the narrative free to vary how the outcome comes about.

During nine interventions under the trapdoor the party reached the right rooms. Chess turned into a six-sided game where kings moved first and sacrificing the king seemed viable. The page ended with Harry hurt in Ron's place and no further turn available. Let a preset describe the rules and dependencies of a challenge. Preserve an earned departure from the expected outcome and let the player respond to immediate danger before moving to the next date. Check both a game of skill and a physical rescue.

### P10. Stop asking the writer to do things the reader rejects

The local 35B run through 8 February took 46 prose calls for 14 pages. Replies took 231 seconds including 119 seconds for 32 retries. Replaying the saved drafts reproduced all 14 selections. Of 41 strict attempts, 26 failed to parse as playable prose and 13 missed the style threshold. Five relaxed attempts followed. The outline said “you agree” on eight pages and “you promise” on one, while the reader protects the player's choice. All five rejected copies were visits. Draco's final ink delivery repeated a private motive twice, despite an earlier, better draft being readable on a second pass.

- Keep proposed choices open in the outline. Give the writer the visitor's public action separately from private motives. Explain the specific problem in the next request when a page is rejected.
- Compare all eligible drafts under the same rules before selecting a fallback. Keep hard checks for time, distance, identity, privacy and player decisions. Benchmark drafts per page, wait time and the final stories on a student game and another setting, including a visit, a letter and a decision the player has already made.

### P11. Give everyday events the same limits as the named cast

On 20 July an anonymous owl delivered a letter and held a conversation. A different draft kept the owl silent and let Dad speak. The preset describes the bird's behaviour but never makes it a contact. A holiday plan also got a reply from someone whose mail was being intercepted.

- Let an author specify what a background creature can do in a particular world, including speech, without making it a contact. Use the same limits in the outline, page, follow-up, rewrite and any fallback. Test a regular bird, an established talking animal, a speaking device and an ordinary human messenger.
- Let ongoing events restrict delivery or availability without revealing why. If a message is intercepted it can be sent, but an answer from the intended recipient needs a viable route. Verify what each side can know across a long skip and in direct conversation.

### P12. Check recaps against the speakers and stop recycling props

After the September pitch confrontation the recap said Nell insulted Draco, then quoted Draco saying those words to Nell. Ron's broken wand and the consequence of using it were missing. In Defence class a lens cap from a March encounter was still in her hand in September. The newspaper headline “The Flying Car and the Flying Car” passed the title checks.

- After the duel, the saved plan said a Shield Charm succeeded. On the page a fire spell singed another pupil. Settle the actual spell, target and result, including hazards and mistakes. The lesson cannot award a technique only present in an earlier outline.
- Compare the recap with the most recent speaker and action lines. Keep the target, speaker and effects distinct. Verify insults, apologies and promises in both directions. Preserve consequences of a broken item until repaired.
- Keep the literal text of a signed note accessible after delivery. On the last night of the second year the player signed a note for new pupils. The final writer received the name correctly but omitted it in the page. Verify that the recipient can read the actual note later, with the right sender, even if the narrator abbreviated it.
- Preserve ordinary objects across conversation, actions and scenes. Nell's hand-drawn guide and a famous enchanted map are two different objects. Confirm that a shared word cannot move one item's history, powers or owner to another. Check two ordinary copies of a key or photograph as well.
- Separate an object being owned, carried or physically in use. Put props down between unrelated scenes. Check title repetitions inside a single title as well as across the diary. Include an actual contest, a misfired spell and an everyday workshop accident.

### P13. Track temporary conditions resulting from story events

The morning after Halloween the game made a petrified cat chase a drawing. Her owner's profile said she always accompanied him. The preset described the attack but only supplied a generic fact about pupils. The same year several named patients lack a recovery date, and Harry told Nell that Lockhart fixed his arm just after losing the bones.

- Let an author link a participant's condition to a public outcome, with its own end event or date. Include named animals, bystanders and people without a playable start. Offer a preview of contradictory standing descriptions and missing participants. Let an injured student in a bed still receive a visitor when appropriate.
- When someone returns, reconcile their own memories with the public news and the period they missed. A recovering student was caring for another patient in the library while both were immobilised. Her reply initially announced a prison escape two months early. A different draft was rejected for mentioning a teacher from the question and a headmaster named in that day's public news. Test fact by fact for confidentiality while still keeping actual private information out.
- Declare everyone required by a recurring scene separately from its possible speakers. The January curfew scene described the caretaker's cat without naming her, and listed only the caretaker as a requirement. Test an absent secondary participant, a substitute and a later repeat after recovery. Let an author combine the usual holiday exclusions with a one-off absence.
- Resolve a new condition only when the outcome happens, and only for those affected. Include the visible effect in relevant conversations, recaps and scenes, even on the day of the incident. Test a prevented attack, a visit, a conversation about the victim, a skip across the cure and undoing a rescue. Nobody should learn the hidden cause in the process.

### P14. Let concerns and temporary tasks end when the situation changes

From 13 September 1991 through 31 May 1993 Nell's current worry stayed “Harry Potter's safety after he ran into the Forbidden Forest”. She studied, celebrated birthdays and played chess with him in that time. The game also kept a poltergeist watching the group “for five minutes” as an active threat weeks later. Her Magic, Rest and Composure stayed at 100, 98 and 100 for six consecutive advances around the attacks.

- Give a worry or short task a source moment and a way to resolve it. Check new evidence at the end of the scene and after a skip. Distinguish a missing person who turned up from lasting fear or grief. Keep the original memory in the diary. Avoid carrying an immediate threat forward merely because the next page concerns somebody else.
- Check whether a preset's gauges reflect genuine costs, strain, recovery and practice over both short and long advances. Compare the same pupil after an exhausting rescue, a quiet week and a holiday. Avoid charging the player for someone else's injury. Show why a value moved or stayed at its cap.
- Verify that a new concern can take over after a reunion, that an unresolved concern survives and that undoing the reunion restores the earlier state.

### P1. Show who can learn about each story event

An author can name the people present, but an unrelated character can miss an event entirely. A test with two story points gave an uninvolved newcomer no public account of either. The opening request can also carry the next event’s private explanation before the player is meant to learn it. That is a prompt exposure risk. The test did not establish that the player saw the secret.

- In `LifeWorldEditor.jsx`, offer an optional public account and a preview for a participant, a friend and a stranger. Flag a pause with no eligible participant. Reuse the existing visibility rules in `lifeWorld.js`, `personJoins.js` and `personStory.js`.
- Check what individual bystanders can infer as well as what they saw. In the second year the player asked where a friend wanted to go. He supplied the name of the creature another character had identified privately. Test when a different friend learns the answer from the evidence, and when the same conversation stays inconclusive.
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
