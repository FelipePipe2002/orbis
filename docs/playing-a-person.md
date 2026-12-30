# Playing a person

Open News to choose an edition, then use the section names beneath its masthead. New editions can include a reader’s letter, a foreign paper’s take on the same event and a page for your town. War reports use the original published accounts. Only sections with something to read appear. Each edition keeps the town and headlines from when it went to press. Public diary events that qualify for coverage also count toward printing a new edition.

When a life uses another language, the diary writer omits the English sample pages. For a local model, each page and retry ends with a reminder to keep the title, narration and dialogue in the game's language.

What has to change so that a player can be somebody instead of a country: Carlos Gomez, an electrician in Rosario in 2026, or a first-year at Hogwarts. **Built so far: the first three parts** (`runtime/person.js`, `AI/personRequest.js`, `AI/personTalk.js`, `AI/localCabinet.js`, `GameUI/life.jsx`, `GameUI/PersonCreator.jsx`, and `livePersonDays` in `gameplay.js`). The rest is design. Written on 2026-12-23 after reading the turn's code and trying the questions on Qwen3.5 9B.

A loan changes who holds an item. A gift can also change the owner. Conversations check the dated exchange, including a refusal or a return, and keep the last supported date when someone recounts it. A character who was away needs their own evidence. If a page leaves an object behind, the next page needs a retrieval before someone uses it elsewhere.

A weekly club keeps its chosen name when it moves. The meeting place and time belong to the timetable entry. An explicit name that includes a place still works. The writer can use the meeting as context without having the group say its name at each visit.

With the keyboard, Escape backs out of the current edit, then the panel. In a chat, the first press returns to the list. From difficulty selection it returns to the character form with the draft intact. While composing text with an input method, the input method handles Escape first.

## The main choice

`game.country` stays a country: the one the person **lives in**. The person is a record of its own, `world.person`, and `governs` says whether the player also rules that country (an ordinary game: yes, and no person).

The other way, a person as a country without land, is what "Hogwarts: Live Another Life" and "Play as a group" do. It needs no code, but every part of the turn then treats the person as a state: letters from governments, a national economy, rankings, wars. It takes 268,000 characters of rules to talk the AI out of it, and no local model can hold them.

With a home country, the map, flag, news, newspaper, rankings, leaders, planned events and the world's long stories work as they are.

## What stays, changes, stops

| Part of a turn | For a person |
|---|---|
| World's long stories, news from elsewhere, planned events, new leaders, world figures, wars of others | As now |
| Other governments (`courts.js`) | As now, and the home country is one of them: the AI governs it |
| Forces at home, elections (`homePolitics.js`) | Go on, as news; nobody presses the player |
| Orders and their outcomes (`localPlayerEvents.js`) | Replaced by *plans* (below) |
| Decisions (`decisions.js`) | Kept; gains and prices are the person's, not a country's |
| Diplomacy chats | People they know, one conversation each |
| Advisor | A friend, or themselves thinking; never the cabinet |
| Projects | Kept as personal aims (open a workshop, pass the year) |
| Spies, institutions, treaties, deploying troops, War Room | Hidden |
| Economy tab | The person's own sheet; the country's stays readable |
| Rostra | Kept: a person can post, to few followers |

About ten of the local questions say "the player governs X" (`local*.js`), as do the skip's, the order wording's and the suggestions' prompts. They need one shared sentence for who the player is, not a rewrite each.

## The record

`world.person`: name, birth date, work, home (a place on the map), background in the player's words; `sheet` (values); `money` (in hand, regular income and costs with their days); `people` (name, who they are to them, what they want, feeling 0-100, what they remember, at most 12); `trouble`. The scenario says which statistics a person has, in a sheet of its own beside the countries' (`stats.json` has one sheet for everybody, so Hogwarts tells each faction to write 0 for a character's rows).

## What the 9B taught

1. **Judge first, tell after.** Asked in one go, it hired Carlos at a nuclear plant in a day and had him accept. Asked first for short facts (what it depends on, how long such a thing takes, what others answer) and then for the story from those facts, the application was "under way, an interview next week". Four plans: about 10 s and 12 s.
2. **No sums from the model.** It gave a 2026 wage of 485,000 pesos (years out of date), and wrote 420,000 in hand as "forty-two thousand". It picks words ("below the average wage", "half of the pay", "days of pay"); the code turns them into money from the country's figures, pays wages and rent on their day, and shows the balance. The stories are not told the sums.
3. **It decides for the player** wherever a field lets it: "Carlos accepted", "Tom vows not to try again". A free text called "what is left to decide" makes it worse. A choice is its own question with options (`decisions.js`); the telling request is only given what others said and did.
4. **News that reaches a life:** asked which of the news they would feel, it bent Norway's railways into Rosario's fuel. Asked of each item by which way it would reach them (not at all / their work / their town / somebody they know), it was right on all of them: 1-2 s when the items are few.
5. **People talk well** when each has a want of their own and is told what they cannot know. A friend refused a loan for a good reason; a wife knew nothing of China's plans. 2-8 s a reply.
6. **People know too much.** A teacher knew of a pupil's secret plan. Each story is told with who was there, and only they remember it.
7. **Dates with weekdays**, or a Sunday visit happens on a Wednesday.
8. **Where they live has to be checked**: it put a man from Rosario in a suburb of Buenos Aires.

## A person's turn

As built. Everything about them is in `world.person`, apart from the events and the orders: a diary among the world's events would end up in the newspaper, the history and every prompt.

1. **Judge the plans** (`buildPlansRequest`): for each, whether they can do it alone, what it depends on, how long it takes, what others answer, how it went, who feels what, what was paid. Then what is changed in their life: work, pay, home, health, mood, somebody new.
2. **See which of the news reaches them** (`buildNewsRequest`), at most every third day.
3. **Tell it** (`buildStoriesRequest`): the plans, somebody's own act (`whoActs` picks who, by silence and feeling), the news that reached them; and the question each leaves them with.
4. **Code** (`withDaysLived`): pay and costs on the first of the month, the price of each plan, feelings, memories, the diary.

Nothing is written until the period lands, so a question that fails leaves the plans where they were. For a few days that is all, and `applySimulationResult` moves time on with no events (`landPersonDays`). Once a week has gone by since the world's last turn (`worldDue`) the ordinary skip runs as well, with no letters or decisions; what a scenario planned for the days between comes at its start (`overlooked`).

**Protected places.** In the scenario editor, open **Access rules** and name the place that matters. You can require an item, a person who grants access, an observable condition or a combination. Use distinctive terms such as “records room” and “visitor badge”. State a condition as an observable fact, such as “the alarm is off”. With only a place, access needs an authored story event. The scenario stores up to 32 rules in `life.barriers` with `place`, `item`, `holder` and `condition`.

A borrowed credential needs a visible source. A completed handover can span an offer and a receipt. An order to wait nearby or guard a door cannot create permanent permission. A visit ends on departure or return of the item. The game reconstructs this from dated pages so that rewinding also withdraws discarded access. The model may still invent ordinary props. For older scenarios without rules, checks cover explicit credentials linked to a protected story barrier, not every unnamed key. The transfer checks work best with exact names and English descriptions of completed actions.

**Continuing a scene.** A new tactic should have a consequence. Orbis compares each speaker with their own last reply and checks the actions surrounding a repeated warning. An explicit refusal can stand. If a participant is still unnamed, the conversation can continue under the existing description. The review of the exchange uses the surviving lines and only credits a reaction to an identifiable participant. A role label alone cannot cool an acquaintance’s opinion.

A continuation starts from the recorded result. Witnesses may disagree, but a narrator cannot simply declare a recovered object missing in the same outcome. A change of hands needs a visible transfer. Chat can retrieve the matching diary page and its ending even after newer conversations and in the absence of a semantic search result. This lookup uses the same witness restrictions and dates as the rest of the conversation. The language checks cover recognisable, explicit cases. They cannot guarantee every aspect of a generated eyewitness account.

**Introductions** follow the pages the player actually keeps. Exchanging names early in a scene or across a same-day continuation can add a contact, even when somebody else speaks last. A first name or alias must identify a single person, using the speakers on that page to settle a tie. Hearing a name, seeing someone across the room or remembering an old encounter is insufficient. The scene reader and the end-of-round review use the same evidence. Stepping into an older save also checks the earlier pages of that round up to the selected scene.

**One-off invitations** can be answered in the scene, on its continuation or in a direct conversation. The game uses the speaker’s original date for “tomorrow”. A suggestion to ask someone else leaves that person free to answer. People in the same room can arrange things directly. People writing from elsewhere can discuss a future meeting without appearing in the room.

- **Actions → Schedule** shows a firm agreement with the participants, place and time the game could identify. A vague wish, uncertain answer or proposed alternative leaves the date open. The player can still choose to break the agreement.
- A dated agreement follows the existing plan review and story writer. A matching player action and an appointment can share one page. An urgent situation, absence or early stop can prevent a meeting. The diary records missed appointments and unanswered invitations when a skip goes past them without an outcome. An unanswered invitation changes no relationships.
- Rewinding keeps earlier introductions and restores a meeting if its outcome was on a later page. Restarting a chat clears arrangements made in that conversation while preserving an agreement already made in the scene. Past skips in old saves are left intact.
- These checks use the existing public text and calendar without another model request. The text reader covers common English invitation and time phrases. Unclear wording, missing dates and ambiguous speakers can leave a plan unrecognised.

**Talking** (`talkWith`, `buildTalkRequest`, `withTalk`) takes no time. One request for each thing said: what goes through the other's head, whether they say yes, the words, how they feel, what they will remember, and what is settled. What it taught:

- Told only of prices and unemployment, everybody talked of nothing else: a talk is told the season and the papers' titles, no figures.
- "Nobody's servant, may ask for something in return" made a wife haggle over a gift. How warm somebody is follows from what they feel (`WARMTH`).
- Who "him" is has to be said: a foreman who wants "him to work weekends unpaid" took himself for the one who works.
- **Giving up a weekly meeting is the player's to say** (`buildStopsRequest`): asked of their words alone, before the other answers, and only where the two have one. Read off the whole talk, it went by the answer: "I don't remember agreeing to cancel", and it stood in the calendar for good.
- A second reading of the pair of lines says what they settled. A qualified yes can move a weekly meeting when it gives a clear weekday, or end one it identifies. If it calls the answer a qualified yes but says nothing was settled, the pair gets one calendar check on its own. It checks for a weekday and matching words from the proposed time and reply. A form calling it a single date while giving no date but a weekly name and weekday uses those weekly fields. A counteroffer still needs an answer. A refusal or a decision left for later settles neither. A deed set as a condition still awaits agreement. If a yes leaves both one-off and weekly arrangements unchanged, the turn log records the answer and the proposed day.
- A wish is a motive. It cannot reserve every day of the week. A deadline belongs to the day it was given. When possible, a weekday in a promise is dated from that line or page. An old deadline can leave work unfinished, but it cannot keep rolling forward. The next review of wishes reads what happened on ordinary pages as well as plans. Earlier days come as dated background. An expired deadline from an old exchange is marked as passed and, when a summary exists, the line about that deadline stays out of the current conversation. The transcript in the save is unchanged.
- The speaker gets fresh candidates. Before judging them, the game excludes repeats of saved replies, allowing for punctuation, case and the saved line length. It also looks for a run of 14 words from the same person’s last 24 replies, so a new greeting alone cannot give an old anecdote another turn. The whole current day's conversation stays together even after twelve exchanges. Earlier days use the usual window of 24 lines. If every candidate repeats, there is one further try. If that fails, the player can try again and nothing is saved.
- A dated agreement belongs to that day alone. If the player breaks it, the person who waited may react when they are nearby.
- Talk alone moves a feeling by 6 up and 12 down a day at most.

Two rules about money the model needed: a sum the player names in a plan ("tools for 200,000 pesos") is asked about by itself, paid, given or neither; and what they cannot pay for is not offered.

**Public orders with a local model.** When a government asks for a timetable, a report claiming success needs actual clock times. The game compares figures across the order’s draft and report, preserves the published result when polishing other news and can recall that result from the order next turn. Matching accounts can still share an arithmetic error. The game does not track an inventory of every object in the world.

**Their country** (`cabinetOrders`, `localCabinet.js`). Everything the game does with a player's country hangs on its government's orders. So the government is asked for its own, two a week, by what lies on its table (what the forces at home want, the news, the long stories), and they are queued as a player's would be: outcomes, home politics, elections and other governments' memories follow by the same rules, with nothing else changed. They stay in the list of orders, which the next cabinet reads so as not to repeat itself.

**What reaches a life.** Prices, in their own money: costs every month, pay once a quarter (`paidThrough`). News: which of it, and by which way, as before; then what it does, picked from a list (`TOUCHES`), worked out in money by code. An election: one vote among millions, told and not counted (`ballotOf`, `withBallot`).

A person's days are written first and shown at once (`oh:days-lived`); the world's turn, some minutes with a local model, runs behind them.

Not there yet: the advisor is hidden, turns are whole days, a week is the least for the world's turn.

## After a player's first days

Ten days of a player's own (Carlos Rivera, a system engineer looking for work, 2026-12-23) taught more than the test lives. None of his five plans came off, what was under way was never heard of again, and a recruiter he had shown his work asked for it twice more. So:

- **\*What is done\* is done** (`splitWords`, `wordsAsRead`): between asterisks it is told as something that has happened before the other's eyes. `{A word to the storyteller}` comes true: the schema does not let such a plan be refused.
- **Luck is the game's** (`luckOf`): left to itself the 9B says no. Each plan's dice fall by the difficulty chosen at the start and by how the one it is about feels (`leanFor`; having spoken with them first helps). How they fell binds what can be answered, in the schema: good luck cannot be refused, middling luck gets a part of it or a condition (`done in part`), and only bad luck closes the door. A scene stepped into ends badly by the same rule. What the player settles between braces is written by the model itself first (`so`), and what follows agrees with it.
- **What is under way comes back** (`pursuits`): by how long such a thing takes, as one of the plans.
- **Days are scenes** (`shape` in `buildStoriesRequest`): a place, a few lines of talk, how it closes. Asked for one list of lines, the 9B put the whole family in a room to recite what they want; so the people there are only those it is about, and code drops the others' lines.
- **Stepping in** (`personScene.js`, `withSceneBeat`): a page of the last days goes on from what the player says or does, and can end another way. Nothing is settled by the first word.
- **Time stops** where somebody stands there and waits (`stoppedAt`); what was still to come is kept. A single activity classified as practice or a plan marked both in progress and spread across days can continue even if the referee also calls it a single decisive moment. Danger, a match and a scheduled story point can still stop it. Visits, missed appointments, news and free pages use the shortened interval. A stop today leaves no room for a visit tomorrow.
- **Birthdays and stage changes** use the dates of the scenes. The referee sees the starting day and dated changes, even when the list of selectable days includes the opening morning. The week is drafted for the stage it will serve. A page set on one day uses that day’s age and term. A conversation and its judge get the player’s current record after an earlier birthday or in a staged life. Past words remain intact. A model can still contradict the record or make up an observation.
- **Long replies** retain up to 700 characters when saved and read back. Longer answers favour a complete sentence before they reach the player. The player’s input limit and the duplicate check on the first 600 characters are unchanged. Older saves cannot supply an ending that was already lost.
- **Eyewitness answers** draw on the latest three shared pages. A date later than the conversation is ineligible. The local reply judge receives the most recent one, alongside any relevant older scene. Both use the same witness and name checks. In local conversations with a shared scene, one of the three draft requests puts the evidence beside the current question. The two rankings score support and perspective in place of rewarding novelty. This is a preference among generated replies and cannot certify that a witness is telling the truth.
- **A point on the map** (`place`, `PersonMarker.jsx`) records where the player is, which can be abroad. The campaign country still governs the wider simulation. A home, school or explicit starting location can use an estimate checked against the map. A place mentioned by a speaker or the name of an animal cannot move the pin. If a destination cannot be verified, the pin stays at the last known position.
- **The screens every game has** (`life.jsx`): the chat, Actions, "My days" under Events, "Myself" in the country panel, Rostra as oneself. There is no panel of its own any more.

## In what order

1. **Carlos for a week (built).** The record, creating him from a few words, plans judged and told, money by code, the person's panel, governing screens hidden.
2. **People (built).** Conversations with them, what they want and remember, acts of their own, agreements that come to pass.
3. **The world reaches him (built).** News in his life, the home country governed by the AI, the world's turn once a week.
4. **Scenarios with people.** A sheet for persons and ready characters in the Scenario Editor; Hogwarts made with it, its canon as planned events with needs.
5. Parts of the day, then a person who comes to power, or a ruler who loses it and lives on as somebody.

## Known by others

"If i'm no one then no one will interact with my tweet, but if i'm a renown actor then i will see responses" (the same player, 2026-12-23). Fame belongs to a person alone; a country's leader posts as before.

- **Words by the AI, figures by the game** (`runtime/fame.js`). The AI says how a post is taken (`LANDS`) and who would tell of a deed that was not there (`TALKED`, asked of each plan by itself: asked of all the days at once, a second-hand car was the talk of the town). Likes, reach and followers follow from those words and from how many follow already. Whether a post can go round at all is the dice's: without them everything did.
- **A post is read at once** (`reactToPost`, `AI/personPost.js`), not at the next skip. Code settles who answers: for somebody unknown one of their own people or nobody, for a star fans, critics, colleagues and the press. Nothing is asked of the model where nobody answers. Whoever of their people answered remembers the post.
- **`*A picture*`** is genuine and shows what it says; `{it goes round}` comes true, as everywhere.
- **A deed the country talks of** is posted about by others (`talkOfDeed`) and offered to the newspaper (`inThePapers`).
- **Paid posts**: from `known` on a brand writes now and then. The model makes up the brand, the game the sum.
- The world's own turn hears of a person's post only where very many saw it, and never as an order.

## What they are good at

Asked for by the same player: general abilities everybody has, custom skills from 0 to 100, words for the AI and numbers for the game.

In a new school life, **School lessons** and practice you choose are separate. Lessons contribute 0.12 days of effort per day in term. The scenario's school dates stop that credit during holidays and after the last year. A school without a calendar counts all elapsed days. You can choose no extra practice and still learn in class. An existing save keeps its current routines because older records do not distinguish the school's choice from yours.

**Lessons and electives.** In the scenario editor a subject can start and end at particular stages, require a signed choice, list supplies and name the person who approves a change. The cast profile can give a character a previous registration or experience. In **Myself → Skills**, open **Lessons and electives** to review the choices and exercises recorded so far. A high skill alone never signs someone up. A change after signing needs approval at the place of study. The timetable, lesson effort, equipment, shopping and assessments follow the effective choice on the day in question.

A subject in `life.subjects` can also have `lessons`. Give each exercise a name, alternate names for the same technique, the stages where it is taught, a teacher, equipment and an assessment style as needed. Repeat a technique at a later stage to change its equipment or instructor. For restricted practice give a reason, a permitted alternative and, optionally, the tag or field that grants permission. A field value such as `yes`, `approved` or `valid` counts. For example an apprentice can draw a joint at home even if the course requires workshop supervision for cutting it.

`person.courseChoices` holds dated registrations. `person.learning` distinguishes seeing, trying and mastering an exercise. A partial or failed attempt can still be useful in revision. The game looks for visible performance on accepted pages and looks back through older diaries when rules become available. Private notes, proposed actions, someone else's demonstration and an answer supplied by a tool cannot establish a student's success. A new independent attempt can. A teacher gets evidence about their own lessons. The checks use the configured names and aliases and conservative English narrative cues. A paraphrase without a recognizable exercise can go unrecorded. No additional model call is needed to read a record.

Skills shows the whole increase, to hundredths. A plan in the diary shows only what it added beyond lessons and your chosen routine. The strongest practice plan in a subject gets that credit once. For example, two pupils starting at 30 and practising different subjects every day for 60 days reached 34.13 in their chosen subject and 30.53 from lessons alone in an ordinary-talent test. Either can learn faster with a good teacher.

**Myself → Life → What you can do** lists abilities earned when a custom skill passes 20, 35, 50, 65 or 80. Starting above a mark does not grant past awards. The same end-of-round reading that reviews friendships can name up to three new techniques. If it has no suggestion, the game supplies a general ability for that step. Each award stays with the skill and also appears in round comparisons. Returning to a day before the crossing removes it.

When a later plan directly uses a technique in a test of the same skill, the referee is told that part is within reach and gives a small advantage on a risky attempt. This can still fail against a stronger opponent or outside obstacle. No ability grants access to a place or overrides a decision the player made.

**Myself → Life → Standings** appears when the scenario defines a head-to-head competition. The event names the side that earned a point. Score changes appear in the recap and the comparison before returning to an earlier round. A scene still in progress has no public result until it ends. A tie, a delay or an unclear result earns neither side a point.

Scenario authors can add up to eight public competitions to `life.standings`. Use a unique id and the exact skill and contact names. For example, a rowing series could use this entry.

```json
{
  "id": "series", "name": "River Cup", "skill": "Rowing",
  "rival": "Jo Park", "side": "Swifts", "other": "Kites",
  "from": "2026-06-01", "until": "2026-07-15"
}
```

A player can race Jo Park on either boundary date. The referee has to identify the contest, the rival and the relevant skill, then report an actual win. A plan that dictates its own result, a bulk action, a refusal to compete or two indistinguishable series does not qualify. On the closing day the higher score wins. This rule covers two sides facing each other, without simulating a league of off-screen teams.

- **Two scales** (`runtime/skills.js`): in the six general abilities 50 is an ordinary person; in a custom skill 0 is never done, 70 could live from it and 100 is the best there has ever been. The AI reads and answers in level words only.
- **Growth is one curve** by talent and real days of practice: `most · kt / (most + kt)`. An ordinary person who practises every day is at 14 after three months, 36 after a year and never passes 72; a prodigy is at 63 after a year. Seven single days are worth what a week is. The AI decides talent (from the player's words) and how much a plan has them practise; the player's daily practice is theirs. The two are not added up.
- **What a plan comes down to is asked before it is judged** (`buildNeedsRequest`, some 5 s for four plans): training, a trial, or neither; by which skill; how good one has to be. The gap moves the dice, and too far below (`FAR_BELOW`) only a refusal or a failure can be answered. Left in the judge's own question it was ignored.
- Told in words what is learning, the 9B still put German under Intelligence: of the general abilities a plan can train only Strength and Agility are offered, and the rest is a new skill.
- The player's figures (`set`) are never overwritten. They can be changed until the first days have passed with them.

## A talk that went in circles

For a one-off visit, the reader checks whose words proposed the time. Asking when you could visit leaves you free to decline. You can propose a date yourself or accept a time from the other person's preceding reply. This check uses the existing interpretation request. When the proposed date has no supporting offer, the game keeps the transcript and skips the reader's new summary and wish. The previous memory remains intact.

When the game corrects a fact, it keeps one previous account and links each version it can verify to the diary page or private exchange that established it. Someone who missed the correction can still remember the previous account. The writer gets the current version. Editing the consequence of a missed deadline cannot renew it without evidence of a new deadline for that task.

When a conversation retrieves an older scene, the friend and the local model comparing possible replies get the same account. It distinguishes the player in the narration from the person speaking in each quotation. If the game still has the two speakers’ lines from that day outside the recent chat window, it can include up to four short lines with their names. It omits notes to the narrator and other people’s chats. Both rankings can check the details of a question and the direction of a promise. A retrieved scene can still be misunderstood.

Recent memories and older diary search use the same witness check. A letter or a conversation with named participants belongs to those people. Mentioning a third party does not give them the exchange. Witnesses see the resulting scene without the player's original instructions. Private pages, lines, notes, dates and agreements stay out of the speaker's evidence. An older scene with no participant list can still be found by a name in the narration outside quoted speech. A shared first name is insufficient. This fallback cannot prove attendance from prose alone.

A landlord had come to offer a neighbourhood delivery job. Asked about it, he spoke of "the very delivery route you need to take to pay your rent" and a Chinese blockade, five times over (2026-12-24). Every cause was ours:

- **He had forgotten it.** Since pages of the diary are scenes, a visit has `lines` and no `text`, and the talk read only `text`. `pageTold` gives both.
- **He was forbidden to answer**: no sums, and nothing that is not written. Now everybody knows everything of their own business and may settle an ordinary detail, with `pricesTold` for what things cost.
- **He could put it off.** Told to explain, he would once his offer was accepted. So the schema asks first for the plain answer (`fact`), then for the words.
- **The headlines were in his hand.** They are given only where the player's words share one of theirs.
- **What he wants was written anew after every line**, and became that the player stop asking. It changes only where it is said to be something else (`still`).
- **The talk had no dates**: a mother asked how she was went on with last week's "let us go right now". Earlier days are set apart as over.

`withTalkBegunAnew` takes back a day's talk.

**Everybody has skills.** Each person they know is asked about once, all together (some 4 s for five): one skill, its level, what stands out. The rest is worked out. After that a talk or a plan carries a line about whoever it is with. `teacherOf`: who likes them and is clearly better makes them learn 1.4 times as fast. In a contest (`rival`) the other's value takes the place of what the plan asks for.

## One look

A person's screens are the country's, with something added ("reuse the diplomacy chat, and add things to it for the player", 2026-12-24). The parts are exported where they are used: bubbles, rows, heads and the box in `chat.jsx`, rows, tabs and the box in `actions.jsx`, a result in `orderResults.jsx`, cards in `homeFront.jsx`, `stats.jsx` and `statParts.jsx`. `lifeChat.jsx`, `lifeActions.jsx` and `lifeDossier.jsx` put them together for a person; `Face` stands where a country has its flag. Change a part there and both change; `lifeSharedParts.test.js` holds them to it. What others are good at counts, and is not shown.

## Lives played to judge them

Four lives on the real 9B (a cook, a guitarist, an actress, a village doctor; 2026-12-24), each some days and a month. What they showed, and what holds since:

- **Long skips never ended.** A month stopped on the sixth day at a casual invitation. Beyond `STOPS_WITHIN` days nothing stops it; what was asked waits, twelve days at most.
- **Two ways to tell** (`isTold`). A player wanted neither summaries nor nothing but talk, and showed a page of another game: one paragraph, concrete, with a line of speech where it counts. What was done alone, what goes on for weeks and what an animal does is told; visits are mostly scenes. It is written in three parts: up to the words, the words, what is done on them. Asked for before the story and set under it where it was left out, the line had nothing to do with the page.
- **Who people are is asked once** (`manner`, with their skills): without it a boss "who shouts" was gentle. A cat had posted on Rostra: `animal`.
- A non-speaking animal answers with a single movement or sound. These turns cannot make a deal, accept an invitation or arrange a payment. Scenes and diary pages check for speech attributed to a known animal before cleaning the text. When a batch contains a bad page, the game can retry that page separately. In a fantasy setting, `speaks: true` on a cast member allows ordinary conversation when the character is introduced. Some turns of phrase and languages can still escape detection.
- **A companion keeps its identity.** Keep the species in `species` and other names in `aliases` when available. Older games can still use the full relationship description. The plot and its editor receive the same identities. When a passage names a creature, a short model check compares the draft to that record. If a revision changes the creature, Orbis tries the earlier idea or returns to the original event. The diary checks the selected prose again before saving. A quiet encounter with only non-speaking animals can pass without dialogue. These checks add model calls to affected scenes and leave existing diary pages untouched.
- **Money and practice by the time**: `times` is asked first and `earned` is one time's, with the sums beside the words. A paid dinner for eight had brought eleven dollars.
- **"My flat" was the flat of the last man named.** Whose words the plans are is said beside them.
- **They came with the same thing twice.** What they came with last is kept (`came`) and left out, and a question without an answer is what they come back for.
- **Feelings go back to what lies between two people** (`base`), slowly. Pay does not fall without new work.

To play one again: the scripts are not kept; `gp.bringPersonToLife`, `simulateTimelineJump`, `talkWith`, `stepIn` and `reactToPost` run under Node as in `scripts/playtest.mjs`. (There, with no map drawn, the first look for a town waits a minute for the map's catalogue; in the game it does not.)

## Lives of their own

**Myself → People** keeps the most recent turning point in a relationship, with a date and the words on the page. It appears again in the next talk and in the preview of a return. The usual end-of-round reading (`personChain.js`) can identify a friendship, confidence, defence, rivalry, falling-out or reconciliation. The game checks the quotation, who was there and the direction of the change. Friendship requires at least 55 warmth and confiding requires 65. Reconciliation needs a prior quarrel or rivalry. A small kindness still affects warmth without erasing the scene. Old saves start without a recorded turning point.

"Other characters does not advance in their life … make it feel that the world is real and things advance if you do nothing" (2026-12-24). `AI/personOthers.js`, `whoMoves` and `withOwnLives` in `runtime/person.js`.

- **Each has one matter at a time** (`matter`), in a part of life the dice pick (`AREAS`), so that not everybody has the same. Left to choose, the 9B gave everybody a loaf of bread and a wet fuse box.
- The five closest contacts take turns first, starting with whoever has gone longest without progress. The weekly check still moves at most five people, starts at most three stories and allows one letter in a week or two on a longer skip. Busy people can make progress without writing. A private step never uses up a letter.
- In **Myself → People**, the three latest updates each person has shared appear with their dates. A newer secret cannot displace those updates. Someone who has yet to tell you their news can still do so in a talk.
- Private developments stay with the owner in the save. When writing dialogue the speaker can draw on the parts they are willing to share. Neither a secret update nor its private outline goes into those requests.
- A circle or quarrel can involve two contacts from the same earlier scene. A scenario resident can only choose a participant who is there. The existing outline can name a partner. They get the completed steps naming both of them, never the outline or a step the other took alone. Even when a skip covers two steps, only the shared part belongs in the other person's talk. A shared event the player has heard can shape a later invitation. This uses the same weekly requests and the same history.
- **It is laid out once, from its first step to a good and a bad end** (`buildMatterRequest`, some 5 s). Asked week by week what comes next, the 9B told the last week again, whatever it was told of not doing so. From then on the game takes the next step by itself, about every other week, and the dice choose the end; whoever the player has talked with lately fares better.
- **Only their words are asked for after that** (`buildNewsOfRequest`, some 2 s), and only where they write or post. A step told a second time by the model came out thinner, so its own sentence is kept as it is.
- **The player is not named where it is laid out**, nor is their home or trouble: told of a man over a bakery with a cat and a rent to pay, it gave his mother a sick cat, his boss the bakery's debt and his friend the rent. Told his name, it had him lend the money.
- **One life a request.** In one answer for all, the first one's generator stood in every house, and one piece of news swallowed them all; the news now touches one of them at most.
- **"As a good novelist would" brought light, rain and silence**, and nothing happened. The steps are asked for as a record: who does what, to whom, and what comes of it.
- What they have not told yet they know in a talk (`ownLife`), and which of it was told is asked with the answer (`told`). What they hide they hide there too, and no screen shows it.
- **A wish that has come about is over** (`AI/personWants.js`, `wantsDue`). It had changed only by what was done or said with whoever wished it: a father wanted his son to find work for a week after the son had it, since the mother had gone along. Now, once something was done or said, every wish is held against it, and the line that shows it has to be named (`where`): without that a phone nobody had bought was bought. What they want next is asked by itself and without the old wish, which it repeated in other words; what kind of thing it is, the dice say. Some 6 s and 2 s.
- **Days without a plan** have a page of their own (`ordinary`, `sideOf`), asked for by itself: beside a visit, it told the visit again.

## The times they live in

A country was at war and cut off by a blockade, and nobody in the life lived there said a word of it. "It should not be only war … small events like a treaty the character might not notice and that is right, unless he is a diplomat" (2026-12-24). `AI/personTimes.js`; `withTimes`, `timesTold`, `timesSign` in `runtime/person.js`.

- **Gathered by the game** (`mattersOf`), once the world has moved: the country's own wars with their events, one matter for whatever is wrong with the economy, streets without patience, the events at home and the great ones abroad. Asked of prices, work and growth one by one, it was three crises.
- **What is seen first, then how far it reaches** (`buildTimesRequest`). `least` holds it to the game's own figures: a war of their own is never "nobody notices", nor is 300% inflation mere talk.
- **What is far away is asked about once more, alone** (`buildAfarRequest`): among ten others, a bombing in Kyiv had taken the rice off the tables of Tandil. Asked by what way it could reach a household there, a closed strait and an epidemic do and the bombing does not.
- **Signs** (`buildSignsRequest`) only for what begins to change ordinary days, or changes them more: three, by corners of life the dice pick, what it is to this person, and what it does to their purse. It is looked at again each time the world has moved, and grows, eases or passes.
- **Where it shows**: a page of its own when it comes, worsens, eases or ends; the referee of plans; the ground of every page and talk; what begins in the lives of others (`touched`); mood. On a single page or visit by the dice (`timesSign`): told of it everywhere, everybody speaks of nothing else.
- **What changes nobody's days** is still asked about by itself (`buildNewsRequest`): the river treaty reached the diplomat "through their own work", and the clerk not at all.

**Voices** (`VOICES` in `AI/personSkills.js`): how each writes and what they call the player's person, asked once with their skills. Told to write "in their own way", all wrote the same tidy three sentences.

## A life remembered

The diary was kept for half a year and then lost, everybody remembered six things, and the model was told the last eight titles. `AI/personMemory.js`, `AI/vectorReader.js`; `openPages`, `chapterDue`, `siftDue` in `runtime/person.js`.

- **Every page is kept** (`DIARY_MOST`). Once `CHAPTER_AT` pages are open, all but the latest become a chapter: up to five pages that mattered, a line each and in the order of their dates, and a title. The lines are also what the model is told later (`storyTold`): in one sentence for all of it, a father's crushed fingers became "a brother's hand". Told as a story, a van somebody had been lent money for was the borrowed van and the end came first; asked which page and then for its line, it holds. More than eight chapters: the first four become one, by choosing which lines stay, word for word.
- **What somebody never forgets** (`lasting`, four at most) is chosen from what falls out of their memory (`older`), each thing weighed by itself. Asked for the numbers of the great ones, the 9B kept a cup of tea and forgot a loan. Good or bad for life moves for good what they come back to feeling (`base`), and now and then a visit touches it (`oldThing`).
- **The right page at the right time** (`pagesAbout`, `nearestTo`): what is said or planned is held against the older pages by sentence vectors, those lived with whoever is spoken to only. On a life of forty pages Qwen3-Embedding put the right one first for twelve of twelve questions, also in another language; from 0.27 with one person and 0.38 among all, small talk brings nothing back. The model the game carries finds fewer and none that are wrong. Without either, nothing comes back, and nothing else changes.

The opening and ordinary scenes (`days` written in the second person or with dialogue) take part in this same search. Old summaries of a stretch of days stay out. A talk still gets only pages the speaker lived through (`wasThere`), excluding those already in the recent history.

A talk allows twenty seconds for the older pages and the question together. A plan allows four. On timeout the turn log gives the limit and number of pages, and the conversation or plan continues with what it already knew.

**Old friends** stay in `person.archive` when they leave the sixteen active contacts. The chat list includes them. Choose the pin beside a name in Conversations to keep the person at the top, or choose it again to unpin. A pin follows the contact between the active list and the archive without changing who takes part in the story. Returning to a round restores its pins along with its chats. Meeting one again, addressing them, or mentioning a full name or an unambiguous first name brings back the saved person, including their talk and older memories. The archive stays out of the active cast sent to the writer. A confirmed loss removes the person from both lists. An older save can preserve the records it still has, but cannot recover those already discarded.

## The days as one chain

**Myself → Life → Your rules for this game → Story style** changes the tone of future pages. Choose comedy, mystery, adventure or everyday life. Romance appears for adult players and calls for established adult characters, mutual consent and a fade to black. Scenario default clears the preference. Each life and each saved round keeps its own choice. The planner, editor, writer and fallback story request receive it alongside the author’s guidance. This leaves appointments, decisions and the rules for judging plans alone.

Free hours can bring an outing, a celebration, a friendly competition or a quiet evening conversation. The last four choices travel with the diary so a new round can favour different activities. An empty slot up to two weeks before a date you agreed can show preparations. The date itself stays put. The game already lets you play a contest over several exchanges and lose. It does not interrupt every week with a compulsory contest.

When a friend visits, one of the last three shared jokes can come back with a twist after a week. The regular end-of-round reading can mark one exact line of dialogue on its original public page. Only the named friend who was there can bring it back. The writer decides what counted as funny. No separate request is needed.

After twenty public story pages the planner and writer can get a short reminder to vary a recurring subject or turn of phrase. A subject has to turn up in both the heading and the first sentence on two pages, and on more than a third of the pages overall. Known names, plans, appointments, facts and open matters take precedence. It is a writing suggestion, so an object that matters can still come back.

The scenario’s page guidance goes to the planner, editor and page writer, including the local requests. The raw draft is checked for a heading that swallows the first sentence, copied notes, names lifted from an example and answers to questions you have not chosen. These checks apply to recovery drafts too. The decision check recognises some direct English answers and actions and can miss decisions made by implication. Before trimming individual sentences the reader checks whether the last fourteen words repeat a recent ending, even across several short lines. It asks for a fresh draft within the existing retry limit. A brief callback or wording required by the event can stay.

"Check another game … that has really good events so you can compare to ours" (a player, 2026-12-25). Its pages were one story: whom one had met on the train sat beside one at dinner. Ours were asked for one by one, and knew nothing of each other. `AI/personChain.js`; `tellAsChain` in `gameplay.js`.

- **The game lays the days out** (`layDays`, `eventsFor`): how many events, on which day, at what hour; what is certain (`beatsOf`: plans, visits, letters, news, the scenario's story) in its order; and what goes into those between (`GOES_IN`). Asked to plan them itself, the 35B took a minute for a list in which dinner came before the train.
- **Then it is asked what happens, in plain words** (`buildIdeasRequest`, some 6 s): a numbered list, one sentence each, built as "somebody wants something, but …, and so …". (Free, it gave "Vera refused, citing patient privacy"; told to surprise, a key taken out of a dog's stomach with a spoon. The "but" gives the turn and the "and so" what the next page begins with.) An example here is copied, name by name; so there is none.
- **Then the pages, one at a time** (`buildPagesRequest`, `PAGES_AT_ONCE`), to "you". (Three in one answer took longer, 38 seconds for six against 27, and the third was the thinnest. An AI that is paid for by the request still writes three at once.) The manner is shown, not described: two finished pages of another life stand before the question as if they had been asked for and answered (`SHOWN`, `askLocalText` `shown`). Fifteen rules against smells, light and silence had changed nothing; two pages changed all of it. The notes are one sentence each on purpose: longer ones were copied out. With no notes at all it fell apart after four pages ("You go to the door. You open it."). What was told before is given as its notes, and only the end of the last page as it stands. A sentence that has stood there, or stands twice on a page, is left out by code (`readPages`).
- **What the player set out to do comes first** (`ownAsked`): the longest pages, asked for after the notes and never in them, since what stands in a note stands on the page. A plan anybody can simply carry out (`simple`, `personSkills.js`) is carried out, and whether it is for a later day is read from the player's words and the calendar (`saysLater`): asked of the model, "I help George on Saturday" was told as it went on Saturday and put off in the same answer. The pages of the last days a plan is about are given to the referee whole (`pagesTouched`).
- **A page is sent back** when it is stuck, choppy, tells the note or another page over again, or has lost its beginning; an "I" is turned into "you" by code, and animals are not left a word.
- **What goes into the free pages is people** (`GOES_IN`): a favour, an hour with somebody, two who want different things, something that goes well, a new face. Things that cannot be explained are for worlds that have such things.
- **What stays open** goes into the next days, and into every talk (below).
- **Own moments run through** (`storyHolds`) where they only settle something of the player's person, or where the next one follows within a day. A House is chosen first (`buildChosenRequest`), so that the pages after it know it. Going back to such a page unsettles it again (`chosen` of the last days).
- **A page has a place** (`at`). Each page inherits the previous position until a journey or a scheduled change of residence puts the player somewhere else. Replaying an earlier page restores its location. Step in and Simulate another event use the page's setting and can draw on the full 4,000-character description. A scene keeps up to 28 recent lines and its opening paragraph. Direct conversations use up to 24 recent lines with that contact and still respect what the contact knows.
- Where the chain cannot be told, the days are told page by page, as before.

## More time, better pages

"I could even wait 5 minutes if that improves the quality of the events, characters, talks" (a player, 2026-12-25). `AI/personBest.js`; only with a model on the player's own computer (`isAnsweredLocally`), since elsewhere each try is a request that is paid for.

- **An editor reads the plot, not the pages** (`buildEditorRequest`, `withNotes`): the ideas are thought up, a strict editor says in his own words what is weak and what should happen instead, and they are thought up anew. Given finished pages, his notes were about the plot all the same, and he struck out what was settled. Given a form ("Weak: … Instead: …"), he wrote one sentence six times. Without a word about tone he wanted a blood oath behind a door in a life with a small sister and a workshop.
- **A local page stops at the first good draft** (`firstGoodPage`). The next attempt receives a short explanation when the reader can identify the problem. The writer gets no text copied from a rejected draft. A usable draft must pass `readPages`, have a fresh title, respect absences and name any scheduled meeting. For a meeting it also checks for a conflicting weekday in the title or time of day in the narration, in English. A single unnumbered heading is enough when only one page was requested. No more than 5% of its five-word runs can come straight from its note (except for a scripted story point), and the style adjustment from the usual ranking must reach eight points. That is a fifth of the words in dialogue on a page with no penalties for decoration or copying. Quieter pages can still win in the fallback. Up to three strict drafts are tried. If the reader could use none, it rereads the drafts in recovery mode before asking for more. The existing fallback and judging paths still handle difficult pages and can keep an imperfect one. The editor gives one short line of advice per event. The writing instructions, checks, retry budget and fallback stay the same. Talks usually get three tries and scenes two.
- **The best is found by marks, never by a choice.** Asked which of three answers is best, the model took the one about the traffic; asked for marks from 1 to 10 on four questions, it found the one with the almond tarts. What comes first gets better marks, so it is asked both ways round.
- **Marks love ornament.** After five days chosen by marks alone, smells, eyes and shadows had doubled and the talk was halved. So `plainness` is counted by code and weighs in. Counted against a page as well: what it says of its note word for word (`copied`).
- **What did not help** and is not in the game: a novelist's thoughts about the person before a talk, and sample talks in the prompt.
- **"Eli waits" becomes "you wait"** (`toYou`): the verb is turned with the name, or "you waits" goes from the notes onto the page.

## What is open, and comes back

A key was still a riddle two weeks after its door had been opened, and a dragon promised for Friday was never spoken of again (a school year played by hand, 2026-12-25). `runtime/threads.js`, `AI/personThreads.js`; `withThreadsHeld`, `threadsNow` in `gameplay.js`.

- **The cause:** the open things were five lines in one field, asked for anew after each turn. The 35B copied the old list, five of five. Asked of each by itself, and first *what the pages do with it*, it knew that the key was given back and the debt still stood.
- **A record each** (`person.threads`, eight at most): what, who, its day, what happens if nothing is done (`else`), how it stands, when it was last touched. The lines of an older save become such records.
- **Two questions with a local model,** what has become of the old and what is new. In one, the new ones were the old ones again. The new are asked for without the old in view, and what is there already is left out by code (`isSame`); what it says of that one is added to it.
- **When.** After the days, once their pages can be read, so that nobody waits for it; and before the next days, for what was said and played in between (`unreadOf`, `threadsRead`): then only what is open with those who were there (`threadsWith`). Whoever goes back to an earlier page has the threads of before, and the pages that stay are gone through with the next days.
- **Its day comes** (`dueThreads`, `buildDueRequest`): was it seen to, is a plan of these days about it, or was nothing done? Then it is a page of these days: it comes to pass, or its `else` does. A plan tells it itself.
- **What nobody touches for two weeks** (`quietThread`) comes up once more, one at a time, and takes a step or ends.
- **Three at most in a stretch of days,** in the place of free pages, so that the days do not grow longer. The others keep their day and come with the next ones: of five in one week two had been told, and a match went by without a word.
- **`else` is told to nobody else.** In view of whoever writes the pages it would happen on the next one.
- A day by its name alone was a week late: each is named with how far off it is, "Sunday 26 July (in 2 days)".

## My routine

In **Actions → Plans**, **My routine** accepts up to 1,200 characters. Describe ordinary activities, the people involved and any conditions. For example, “On school days I attend my lessons. After school I run with friends. During holidays I practise the violin at home.” You can edit, pause, resume or clear the routine. A goal describes what you hope to achieve. A routine describes what you usually do. A plan sets out something you want the character to try on this turn.

Orbis considers the routine when you advance time. A suitable moment may become a diary scene showing the activity and what happens during it. The writer can work a small discovery or conversation into that scene. It sees recent activities and the rest of the day so it can vary them. The saved paragraph stays private. A character who normally keeps a habit can still miss it. An unreported activity earns no credit simply because you wrote it in the box.

- The routine uses spare room in the diary. It takes no plan slot and creates no appointment, debt or backlog. Short advances within a day skip routine scenes. A typical full day can show one, with a break after a round that already showed one. Longer jumps can sample several dates, at most a quarter of the available pages.
- Existing commitments, story events and your plans keep priority. During a local emergency the usual week, informal visits, automatic goal practice and optional scenes wait. A distant war alone does not interrupt ordinary life. Recovery or travel can leave room for an activity that fits the restrictions. The simulator checks the situation again on the next advance.
- The game checks dates, availability and simple calendar conditions. The AI interprets more complex conditions. Use a direct plan for a specific action or arrange a meeting for a fixed day.
- A narrated practice session can count toward an existing skill. The same session cannot award a second gain on top of lessons, a training plan or automatic practice. Blocked days do not count toward automatic practice. Taking back a scene keeps your current routine and pause setting while removing credit for discarded practice.

## Calendar and recovery

A scene uses the dates of its own day. A future match is distinct from an earlier training session. News is filtered on the current game date before selecting the latest reports, including when a previous turn is restored. Only a completed event can supply a scheduled headline.

A preset may set `life.calendar.locale` (for example `en-GB`), `holidays` with a name, date and optional aliases, and `breaks` with a name, from and to. Use month and day (`12-25`) for annual entries or full dates for individual years. A break can cross New Year. Authored dates take precedence over built-in holidays. A named day in an order takes precedence over the start of the break.

Visible dated accounts of admission, visiting limits, recovery and discharge inform later scenes. A visit alone does not release a patient. A passing reference to an aid such as a sling stops counting after a month without new evidence. A recent knockout needs recovery before active play. Without a stated duration, that extra check runs for a week and gives no invented return date. A continuing restriction or a lasting condition needs stronger evidence before it can end.

## An ordinary week

"Add everyday life events, to fill in the middle … while focusing on what the player wants and the lore develops, fill in the gaps to make it more immersive" (a player, 2026-12-25), and of any life, not of one. `runtime/week.js`, `AI/personWeek.js`; `hoursIn` in `AI/personChain.js`.

- **Each life has a week** (`person.week`): sixteen hours of it, each with what is done, where and with whom. The game names the hours ("Tuesday, in the evening", `HOURS_ASKED`), and the AI says what is done then: left to say the days itself, the 35B put a pupil's lessons on seven Wednesdays, and then everything on every working day. It thinks the week up from who they are, when and where; nothing in the code knows of lessons or shifts. Tried on a pupil, a repairer in Buenos Aires, a farmer of the year 1200 and a mother in Naples.
- **It is asked once,** some 15 seconds, and again after four weeks or when the life is another (`weekKey`: work, home, town, and where a scenario's own world has them: a school year, the holidays). The last pages are in view then, so that new habits come into it, and what still fits stays.
- **The game says which hour comes when** (`hourFor`): one that fits the day and the time of day, told longest ago, and with nobody who is away.
- **About a third of the pages** are such hours, in the place of free ones, and two pages are always free (`FREE_LEAST`): in one week of Tomás seven of eight were owed, asked for or broken, and he wept over a floor. What is certain keeps its place, and the player's own plans stay the fullest. A scenario's everyday scenes (`scenesFor`) count among them. The planner also reserves space for eligible player routines. During an emergency it can omit all optional pages.
- **The hour is where, and something happens in it:** one line of `GOES_IN` goes into its middle. Without that a lesson was a description of a lesson.
- **It remembers** what its last page was called, so that the next one is about another thing or has come further.

**A standing meeting** is an hour of this same week. A talk distinguishes a single date (`agreed`) from a named weekly meeting with the speaker (`week.hours`). The latter keeps its weekday, part of the day, place and companions when the rest of the week is generated again. A later agreement with that person can move or end it. Starting that day's talk over restores their previous arrangements.

`meetingsIn` places these hours on matching dates before the remaining pages are spread over a skip. Long spans show a sample, up to about a third of the pages. Hours with an absent friend wait. A partial day does not schedule a full meeting.

Meeting names are compared for the same person, ignoring case, punctuation and common leading articles. A move keeps the original spelling. The name belongs to the gathering and the venue to the place. The writer sees both and the game keeps the name off the map. In English the page reader also checks for someone walking into the name as if it were a building.

The timetable supplies the current day even if a note about the same meeting still gives its old day. Changing or ending a meeting clears the corresponding schedule notes. Taking the talk back restores them. Promises about other business and other people stay.

### What carries over between pages

A visit can include an offer without choosing the answer. A letter can be delivered by a silent animal, and blocked mail does not imply that the sender is absent in person. A human or speaking device can use the same description in a different scene. The scene and the delivery route determine which rules apply.

The diary checks the final speaker, action, target, damage and result against the played scene. A plan to practise something is insufficient for a successful lesson. A damaged object can stay damaged even when it is put away. A shared word in two object names is insufficient to transfer their history. A reader who received a signed note can refer to the original wording, including the signature. Ambiguous handoffs can still require a clearer description.

An immediate worry can end after a witnessed return. Newer danger overrides earlier reassurance. Grief and lasting fears can survive a reunion. Timed tasks expire independently. Visible effort, practice and rest can affect a preset's current reserves. A permanent skill and a running total keep their own rules. Recent changes show the cause, including when a reserve could not move past its limit. Free-form descriptions of physical effort and object transfers use English language cues and may miss unfamiliar wording.

## Do not forget

"I forgot about Oliver's meet at dawn, because I played it a few days later: how can I know about it without having to simulate, notice it, go back and write an action about it?" (a player, 2026-12-27). The threads had known it all along, with its day, and had told nobody. `runtime/comingUp.js`, `GameUI/lifeComing.jsx`.

- **One row of what is agreed, open and asked** (`comingUp`), what comes first first, one thing once (`isOne`). What comes of it if nothing is done (`else`) is not among it.
- **In three places:** under Actions (`DoNotForget`), in the Timeline for the days that are about to pass and only what is not planned (`BeforeThen`, `forgotten`), and after the last page of the days.
- **"Plan it"** writes it down as the player would: "You must practise your grip" becomes "I practise my grip", with its day (`asPlan`; in English, elsewhere as it stands). It goes into the box and is not set out to yet.
- **No "tomorrow" in a thread:** kept as it was said, it was tomorrow with every turn, and a rival waited at his board for three weeks. It is written down by its day (`readThreads`).

## Facts that hold

A silver key was with the teacher who had asked for it, lost by the boy who had given it back, and in the crop of his owl, within a week; a sister of eight stood in a tower far from home. `runtime/facts.js`, `AI/personFacts.js`, `AI/personSlips.js`; `withFactsHeld` in `gameplay.js`.

- **Check the handoff against the page.** A momentary grip, an offer and a promise do not transfer ownership. The reader looks for an actual loan, return or gift and checks the parties. It can reject a later page that puts a returned object straight back in the borrower's bag. A dated correction from the injured person can clear an unsupported injury. A review can put a worry about a missing friend to rest only when the friend is visibly back on a page that survives the round. The passage of time alone clears neither condition.
- **Keep each day separate.** A future emergency stays out of earlier scenes and practice. A routine respects equipment the player has already put away. A scene before a departure can keep its original location even when the map moves at the end of that day. Calendar and outcome checks use saved dates and scenario records. Checks that interpret wording, such as a particular handoff or a person's recovery, work best with explicit English sentences and can miss paraphrases.
- **What is so is written down** (`person.facts`, sixty lines, of which whoever writes is shown fourteen: those that have to do with the plans and what comes up, and then the latest): a thing, with who has it, where and in what state; or somebody, with what is so of them, an illness, a debt, a lost home. It stands before whoever thinks up the days, edits, writes and judges them, and in a talk where it names the one who is talking.
- **It is asked as a table.** Asked for "what is settled", in sentences, the 35B gave promises and appointments, which are threads. Asked *which thing*, and *who has it now*, it gives things; and what is written of the same thing again takes the place of what was (`sameOf`).
- **After the days,** once their pages can be read, some 12 seconds. Of what is known only what the pages speak of is asked again (`factsTouched`).
- **Code sees the rest:** a date with the wrong weekday is put right, and "by Tuesday", said on a Tuesday, is the next one (`rightDays`); a try of a page in which somebody speaks who is somewhere else is not taken, unless there is a letter or a call in it (`thereWrongly`); and in the plot whoever is far away is marked as such (`withAwayMarked`). Both know English only. Of 266 pages there were four such slips.
- **Who belongs where:** a scenario's groups (a line of its sheet with `tag`) stand beside those of its cast ("House: Gryffindor", `belongsTo`), and a room that belongs to a house, a family or a trade is for those who belong there.
- **How a page that hung has ended** is told as a page, to "you", also where the player let it go. It was the referee's report: "you, lacking experience, makes a reckless move".

The facts table reads that day's conversations. It asks for the exact words that show a commitment and checks them against the source. A talk supplies the speaker and listener. A request, refusal or declined invitation gives no promise. In English the reader checks the whole source sentence for a commitment to the action. In other languages it relies more on the model's judgement. Evidence can be missed, particularly with indirect promises. An item has one current owner. A loan changes who holds it. The latest ownership record replaces an older one for the same item, including in older saves.

## They come to the player

"I loved that Harry and Ron asked him to find Hermione, that is exactly what I want", and: "not forcing it … let the AI take the initiative, some random day somebody invites you to study, or Malfoy comes and bullies you because of who you are, or somebody wants a duel, or a picnic" (a player, 2026-12-26). `AI/personInitiative.js`, `runtime/initiative.js`; `withIdeasOfOthers` in `gameplay.js`.

- **The others are asked, not the dice.** Who came by was drawn, and so was what it was about ("a favour this person needs"). Now the AI is everybody around the player and says who might come up to them, why just this one, and with what: eight ideas, by people they know, people who are there (a scenario's cast) and strangers with a name of their own.
- **Not everybody is nice.** Each idea has a spirit: they like them, for fun, they need something, something is going on, to measure themselves, or to hurt. What everybody can see of the player (their family, where they come from) is in view, so that somebody can hold it against them.
- **Dice say how many come and which** (`whoComes`): in five days nobody, one or two, never the same one twice, and unkindness once at most. The ideas that are left over are gone: next time they have others.
- **One set of ideas for the days chosen** (`visitsFor`). A roll first tells whether anyone will come. If so, eight ideas are asked for once, using the player’s actual interval and what has just been said. A recent batch from an older save still serves once. A partial day leaves it alone. Long forms ask for compact answers. The sixteen ordinary hours of the week and the eight proposals still have their own fields.
- **The rest of the world** continues through the same turn. If there is no country sheet or almanac entry anywhere, no country can receive a change to its figures. That review advances the date and ages past changes without asking the writer to divide the news between an empty list of countries.
- **The page is theirs:** they begin it, ask in their own words and wait. Now and then the days end there, with the question in the air. What is left open becomes a thread (`runtime/threads.js`).
- **The great moments of friends** (`personJoins.js`). It was asked only whether the player had set out to be there, and a boy whose best friend was in danger was left out five times of five. Now it is asked, too, what those it comes to would think of doing about the player: "of course", "they might well", "hardly", "no". What is behind the moment is told to whoever judges, and to nobody else. Chance has its say between the two ends (`LIKELY`). Of a friend the answer was one of the first two five times of five, of a stranger "no" five times of five. The page is then about being asked along (`fetched`).
- **Their troubles are left out of the question.** With everything in view that is known of them, everybody came to a repairer in Rosario with their own misery, or with what was open anyway.

## The people of an ordinary life

"Do you think it is playable, like have relations, talks, role like a normal life" (a player, 2026-12-26). A young man was played who moves into a flat in Rosario with two strangers.

- **Who they are** (`AI/personPortrait.js`): asked for once more, in plain words, for everybody known: three sentences on what they have lived through and what is good and hard about them, how they are to talk to, and one thing they hide. (A line in a form gave "moves quietly, avoids eye contact", and so she did on every page. Asked for a habit and a thing they carry, a flatmate clicked her keychain on every page.) What they hide is for the model alone.
- **A talk is a talk** (`buildSaidRequest`): the lines go to the model turn by turn, and the answer is plain words, in 2 s. What it comes to (an agreement, a feeling, a wish) is read from it afterwards. An answer told like a novel ("I say, closing my book") is asked for again (`isNovel`), and older lines of that kind are cleaned before they are shown, or it goes on like that for good.
- **A scene is played, then judged** (`buildPlayRequest`): a paragraph of what comes of it and the lines of the others; the form only asks how it stands. Somebody who lives in another town is left out, or a flatmate says "Julian isn't here, so don't wait for him".
- **Why they feel so** (`why`): closer or colder by what happened on the pages, in a line the player reads beside the name. Nobody comes closer by more than `DAYS_MOST` in one day.
- **New people stay** (`met` of `buildLeftRequest`), and family in another town rings (`away`).

## A world to live in

### Give characters fields and stats

Open **Lives and stories** in the scenario editor. You can add fields and stats without creating a cast or a storyline. The preset will still offer its usual game modes.

- **Fields** supports up to 14 named facts. Pick text for a school, a choice for a house or a number for a district. To record a victory year, make a Winner choice with Yes and No, then add a numeric Year won field. Under **Show when**, choose Winner and set **Equals** to Yes. The year stays off the character sheet until the condition is met.
- **Stats** supports up to five measures from 0 to 100. Give each a starting value and describe what raises or lowers it. The simulation uses those instructions when resolving plans. A stat with no change stays at its current value.
- **Cast** lets a playable character start with their own values. A player creating a new character can fill in the fields or import them from the form’s JSON example. Their choices take priority over defaults. A blank field with AI instructions can be filled during setup. Turn on automatic updates for a field if later events should change it.
- **Features → Followers** controls audience counts, changes in recognition and offers for paid posts independently of social media. Turning it off preserves existing counts. Presets made before the switch keep it on by default.

For a school with a calendar, a preset author can link two fields in the scenario data. Set `onEnrollment` on the first field to the school’s name. Give the second field `requiresEnrollment: true` and link its key to the story event that assigns a group. Give each field an `unset` value and use that same value as its `initial` value. A role with `prospective: true` can receive a place later. An invitation or a future start date leaves both fields unassigned. When attendance starts, the school appears. The group waits for its event.

### Edit a character during play

In a character game, choose **Game menu → Tools → Cheats → Character Editor**. Change Health, Mood, preset stats or field values. Add your own fields by hand or describe what you want to record and review the AI’s suggestions. Save the changes to see them alongside the other fields in **Myself → Overview**. They belong to this save. The original scenario and other characters keep their own values.

For a football career, add two number fields named Goals and Assists. Enable AI updates and **Add to the total** for each. Start at zero or enter your existing totals. Tell the AI what counts, for example “Count goals I score in competitive matches. Exclude training and penalty shootouts.” A match where you score twice adds two to Goals. The total carries over to the next match. The same setting is available in the scenario editor under **Fields**.

Use an ordinary number field for a value that changes by replacement, such as the year of a victory. Use a text field for the current club. Leave AI updates off to control a field yourself.

Automatic updates use an extra AI request for new events. The game checks quoted evidence against the narration or completed player actions and accepts only configured fields. Correct any missed or misread results in the Character Editor. Taking back a response also undoes its automatic changes. Returning to a previous event replays only retained changes, without asking the model to count them again.

### Who sees a story and how it ends

In the scenario editor, open an event and expand **Who learns about it**. Preview what a participant, a friend and a stranger can learn. A friend can be invited without having been there. Only a confirmed event can publish the optional headline and account on or after the event date. Leave the account blank for a private event. A pause with nobody eligible carries a warning.

Keep private answers apart from the visible setup. List the clues separately. A character needs their own evidence for each clue. A reader in another town can hear that a tunnel closed without knowing what caused the flood. The automatic check for discoveries in older, free-form scenarios recognises a limited set of English statements. Use explicit answers, clues and phrases in the language of play for more control.

In **Possible outcomes**, put the usual visible result first. A different result needs a trigger established by a previous action. Supply names, places, evidence, contradictions and the details a visitor can discover later. Use short distinctive phrases that a witness might actually say. For a rescue, “reaches the platform” can confirm success. Searching for the missing person does not. Each list takes up to 12 phrases of 100 characters. Keep triggers distinct.

A missed event can still happen. An unresolved one cannot award a linked result on the strength of its outline alone. The saved record separates what occurred from what the player witnessed. A free-form ending needs evidence in the visible story or a clear indication that it happened out of sight. The model makes that judgment, so use authored outcomes for important branches.

**Challenge rules** can forbid a move, require a previous step and describe danger that calls for another player response. **Temporary conditions** apply to named people or animals after a specific outcome. A patient may receive a brief visit while unable to leave bed. Set a recovery date or link a later event and its outcome. Reversing the event reverses the effect. An old, undated minor injury alone is weak evidence for a fresh emergency.

### Make a cast and a story

If the scenario leaves the country open, both a new person and a member of the cast can choose one. A country specified for the role takes priority over the scenario country. Removing the last cast member and event in a simple scenario restores the usual choice of modes. Switching tabs while creating a new person or group keeps the draft until you start or cancel.

Editing a playable role updates inherited work and biography text. The editor treats text identical to the previous role as inherited and keeps a separately written description.

In **Scenario Editor → World → Lives and stories**, choose **Add person**. Give each person a different name and a role. Add a wish and skills if you want to. Mark a person **Playable character** to let a player begin as them. Give them a starting town and age. A character with a birth date already gets their age from the calendar.

Leave **Playable character** off for a teacher, a team captain, a relative or an animal. Their record still travels with the exported scenario. The player meets them through an event, a shared group or an introduction. Changing a scenario affects new games. Existing saves keep their own cast.

- **Profile** sets the name, aliases, role, birth date and first availability. Give different people distinct aliases, especially when they share a surname.
- **Personality** describes speech, forms of address, public appearance and guardianship. An instructor might reassure a frightened trainee but ask someone who took a tool to correct the ledger. Set **Speech** to **Non-speaking animal** for a creature that only acts or makes sounds. Choose **Can speak** for a creature that talks in this world.
- **Knowledge** keeps public background, facts for trusted friends and private information separate. At 65 trust or higher the speaker can use friend facts in a direct conversation. The reason someone lives with a guardian can stay private. The game checks replies against the active record. Some checks depend on the wording and language of the reply.
- **Calendar** sets attendance, absences, affiliations and roles. Use the same field name and value as the player’s sheet to put people together. A role can require a qualification or a minimum stage counted from entry. Link the role to the election that grants it. Mark recurring scenes that require this person, even when someone else does the talking. A missing participant prevents that scene until they return. Alternative speakers remain available for other scenes.
- **Interrupted mail** in Calendar sets the dates when a contact cannot reply by post. You can send a letter during that time. Someone you meet in person can still speak to you. A direct conversation that would need a letter is unavailable until service resumes. Like an absence, a mail interruption can depend on a story event. The game saves it in `noMail` on the cast member. It gives away no reason for a missing reply. An older preset without this field keeps its usual delivery rules.
- **Recurring visitors** can share a description. For example, a silent bird in a delivery scene and a talking bird elsewhere can each have their own speech setting. Link the ordinary bird to the delivery scene and list its other names as aliases. A guardian alone tells the game nothing about whether someone's parents are alive. Put known family circumstances in the character's biography.
- **Relationships** describes one direction at a time. A trust value sets the initial relationship on meeting. Later interactions can change it. Link a friendship and a promotion to their own events so either can happen independently.
- **Preview & audit** shows what strangers and friends know, both sides of relationships and possible gaps in future participants’ records. The preview assumes the scheduled outcome. During play, a linked fact waits until its event happens as written. An open, cancelled or changed outcome does not unlock it. A date range includes its two endpoints. A pair of month and day values repeats yearly.

Choose **Story events → Add event**. Set a date after the game begins and select the people involved. Put what is visible in **What the player sees**. Keep the explanation or a secret in **What happens behind the scenes**. For a playable person who should decide what to do, select them as a participant and choose **Pause for a choice**. Say where to stop. The normal calendar rules for nearby decisions still apply.

**Objects and places in this story** is shared across events. Enter one name per line. For example, add *footbridge* here and *The footbridge is open* under **What must still be true** for a future crossing. When a player mentions the footbridge, the game can check whether that condition changed. A mention alone does not cancel the crossing.

An **Earlier events** link without other conditions means the earlier event must have happened. An explicit cancellation stops dependent events in the same skip. A revised outcome can still count. Written conditions let the story reconsider what is possible.

For a newsroom story, the first event might put a shipping receipt in a reporter's hands. In a second event, let the clerk offer to show a ledger. Select the receipt event under **Earlier events** and put each necessary fact on its own line. A third date can bring the broadcast deadline. Save and reopen the scenario to review the cast and dates.

The editor uses the existing cast and story records. Remove links before deleting a referenced entry. Annual dates, advanced school rules and character settings that the form does not expose are preserved. Leaving the form empty keeps a normal world unchanged. The writing guide remains under **Prompts**. Editing a scenario affects games made from it in the future.

"I want to be able to play the complete story as a new character or one of them", with "points in history … hidden to the player, so that it does not happen that those things do not happen because the AI forgot" (a player, 2026-12-24). A scenario may carry `world.life` (`runtime/lifeWorld.js`, whose head lists every field): what holds there, its money, paper, school and people, and its story. Nothing in the app knows which world it is. A game with it is lived only: no country is simulated.

- **The story is the author's, its days the game's.** A point has a date, what is behind it (`truth`), what can be seen (`seen`), where it stands when it is the player's to act (`opens`) and what is said after (`public`). `storyDue` finds what falls into a stretch of days; the days stop at the first that is theirs. Who only stands near is told what they see. What a year always brings is one point with `yearly`.
- **Nothing is given away.** Whoever writes a page gets `seen` and `opens`. `truth` goes to whoever leads a scene the player has stepped into, and what somebody hides (`keeps`) to that person's own talk, with the word to hide it. What somebody of the cast `wants` is on the player's screen: no secret belongs there.
- **What the player changes** (`AI/personStory.js`). A point rests on plain facts (`needs`) and on earlier points (`rests`). Only where the player's own words and plans name somebody or something in those facts are they held against what was done, one fact at a time, by words that must be in the report, and then twice more by the ways it could have come to an end (`undone`), to choose from with "none of these" first. Asked whether a statement can still be so, the 9B had a man in the Highlands be dead; asked for all the ways in one sentence with "or", it said yes to a rat that had been fed. Shown the story while it judged, the 9B took what was written for what had happened, and a letter home undid four points of it. A point that has fallen does not come, or its page is mended; asked to invent what comes instead, the 9B dreamt.
- **What comes of a deed is told first** (`comes` in `personScene.js`), then those speak who have something new. Asked only for the answers of the others, a race round the pitch was "You lost."
- **The last round of the others is not shown whole** (`saidLast`): the first and the last line of it, and how it stands now (`now` of the page). Shown all five, both the 9B and the 35B gave them back as what happens next, until the page had nothing new. A turn is some 15 s now, not 30.
- **What was done in a great moment counts** (`fallenBy` in `withStorySettled`, `playedTold`). Before it is said how it ended, the facts of the story ahead are held against the page, and the page is read by its end. By its first four hundred letters, a diary that Dumbledore had destroyed was stolen back in fear, as it was written.
- **How it ended opens the new days** (`endings` in `withDaysLived`), with a headline of its own. As a line under the old page, cut at three hundred letters, nobody read it, and the pages after it guessed.
- **A stop is known before anything is written** (`standing`): the days are cut there as soon as the plans are judged. Seven weeks had been written, for four minutes, and thrown away.
- **What a page settles is read, not asked** (`settledOn`): three people had welcomed a boy to one house, and the model put him down for another.
- **How it ended** is otherwise only where somebody lives or dies who was not to, or where one of the author's own turns (`otherwise`) has come about. Left to compare, the 9B filed a death that was written as a change of the story, and the world did not learn what it should have.
- **A great moment moves** with the player (`story` in `personScene.js`): with his friends told only to be people, a boy who had to save somebody was held on his chair until the exam was over.
- **Where people are.** In term a pupil lives at the school (`termAt`); whoever is not there writes letters (`isFar`) and says nothing on a page. Whom nobody can find (`gone`) neither comes nor writes, and cannot be talked to. Before that, an uncle came shouting into a kitchen four hundred miles away.
- **Their own lives go on among their own** (`livesAmong`): what begins for one of the cast has others of the cast in it, who are where they are, and is a thing of every day. With new names, as elsewhere, a famous boy was jealous of somebody nobody knew, and a teacher handed a secret of the world to a child of twelve.
- **What they set out for is the heart of its page** (`is_at`, `turns`, `grave` in `personRequest.js`): what is decided by what they do in it, a trial or a match, stops the days, also in a month; so does life and death. A question somebody asks stops a week, never a month, also where the story cuts it short (`asked` in `stoppedAt`). A plan for a day after these stays in the list (`later`): a Halloween party was told on the fifteenth of September. Bad luck is as large as the thing itself: a morning on the beach had cost a little brother his life.
- **The everyday** (`scenes`): a lesson, a corridor, an evening, one or two in a stretch of days, by the dice, none twice in a row.
- **The first such world**, a fan's wizarding world that is not part of this repository (it is somebody else's), was made of these files: `life.mjs` (school, money, days), `told.mjs` (its rules, how it is told, what lies behind each day a life can begin on, its history), `cast.mjs`, `story-*.mjs` with `needs.mjs`, `scenes.mjs`. Its `build.mjs` writes it as a scenario of its own. It is a fan's work on somebody else's world: for one's own library, not for the game's.

When someone new appears during a term, the reader of the scene records whether they share daily life there. For older saves, sharing a routine in term or meeting directly in the opening scene can supply the missing location. A letter alone cannot. The scenario still decides where its own cast can be.

## How much a model is told

Measured on 2026-12-24 with windows of 131,072 tokens (Qwen3.5-9B MTP and Qwen3.6-35B-A3B, RTX 3060).

- **The window was never the limit.** A request of a person's turn is 2,000 to 5,000 tokens. Given a diary of 120 pages whole (14,000 tokens), both models answered ten questions of ten about it; given only the pages the search found, ten of ten as well, in the same time.
- **What was cut was.** An old page was read by the search to its 320th letter and handed on to its 300th: asked about the end of a page, it came 10th to 48th among sixty. Read whole (`PAGE_READ`), it came first five times of five; small talk then scores up to 0.32, so the bar with one person is 0.33. Three older and three late pages come with a talk, story pages too, and whoever spoke in a page was there (`wasThere`).
- **In the country's turn, too, it was what was left out.** Whoever writes what comes of an order (`localPlayerEvents.js`) was told nothing of the past: ordered to publish the evidence of a hidden tariff, it did not know which. Now the two earlier events nearest to each order go with it, and the event speaks of the 15% of the accord it is about. The related events of a skip are told to 600 characters instead of 200.
- **The 35B is as fast as the 9B there** (about 50 tokens a second; a turn takes some 15% longer), judges as well, and leads a scene better: one step at a time, with what each step costs. In a country's turn of 30 days it took 311 seconds and the 9B 256; the 9B had the United States expose its own hidden tariff, the 35B had it deny the case.

## The story behind a person

"Is there a limit of text … I want to write for example lore about him, his family, secrets about his family … no one knows, only some people" (a player, 2026-12-24). There was: 1,200 characters, of which the requests saw 500. `runtime/lore.js`, `AI/personLore.js`, `GameUI/lifeLore.jsx`.

- **In their words.** Up to `LORE_MOST` characters, kept word for word in passages (`passagesOf`): a paragraph each. Put together, a wish the boy had told nobody stood beside who had taught him, and his father was told of both.
- **Who may know it** is asked of each passage in two plain facts, whether the world may know and whether the family does, and the names of who else does; what follows from that is the code's. Asked in one, the family did not know its own name. The player corrects it by their words: a passage they change is gone through anew, and there is no list to tend.
- **To each what is theirs.** Whoever is talked with is given the passages they know and nothing of there being others (`loreKnownTo`). Whoever writes pages is given those the days have to do with (`loreFor`, by meaning; all, where they are few), with who knows each, and of everybody in a page who knows nothing it says so (`knowsNothing`). Strangers get what people take them for (`seems`), never what the player wrote.
- **A name nobody can say.** `trueName` is said by the family and by those who know a secret. In what anybody else says it is replaced (`asCalled`): told that it was a secret, the 35B had a teacher call the boy by it all the same.
- **Secrets that are told.** "If in roleplay I tell someone about the secret, does the list of people who know expand?" Whoever answers a line, leads a scene or judges a plan says what somebody has *learnt* of the person by it (`learntField`, which does not say that there are secrets). Only where that names something is it asked which of the secrets it gave away, wholly or in part, who heard it, and whether they keep it (`buildToldRequest`). It stands in `told` beside the passage, and in `nameTo` for the real name: another secret does not give the name away. Whoever does not keep it has passed it on some days later; the player's person does not know (`quiet`) until that one lets it be seen.
- Whoever comes to a school in a later year is settled there as the first-years are, and knows nobody there but those who know their secret.

## A character brought along

"I want to send a text to the character creator with a whole history of my character, and it fills the fields" (a player, 2026-12-26), with thirty thousand letters about a boy raised by bears. `runtime/personText.js`, `AI/personText.js`, `FromText` in `GameUI/PersonCreator.jsx`.

- **Code reads what stands there by itself:** headings and entries (`piecesOf`), days in any order (`dayIn`), numbers of skills (`skillsIn`). A text without headings goes by its paragraphs.
- **The AI only says where each piece belongs** (`buildSortRequest`): who they are, what is behind them, the first scene, a rule, an entry. It writes nothing anew. Some 12 seconds for fifty pieces.
- **Who they are** is put into the first person and into fewer words only where it is longer than its field, some 11 seconds more. The day of birth is given to it as certain: left out, it made one up.
- **Nothing is lost.** What was shortened goes into the story as a whole, and so does what was taken for a rule and is no short one. Two hundred and eighty-eight of three hundred and five lines stood in the form word for word, and the others in its fields.
- **Short lines stand together** (`asStory`): each for itself, a sheet of six hundred lines had room for the first eighty of them (`passagesOf`).
- **A first scene of their own stays as they wrote it** (`isOwnPage`, over 420 letters) and is the first page. What comes after its last sentence is settled in a small form (`buildComesRequest`: who or what the scene waits for, why, what they do first, what they ask) and then told (`buildGoesOnRequest`). Told in one go, a letter or a raven that spoke came in the place of the human the scene had seen; with an incident thought up for it, the stranger was forgotten over a grey stone.
- **Whoever raised or follows them may be no human:** `kind` and `species` in `buildBornRequest`. An animal has a manner of its own kind, no voice and no portrait; in a scene its words are left out and what it does stays (`inDeeds`). Whoever has no name yet is known from when they say it.
- **What is typed outlives the form** (`useDraft`): the phone and the wide layout each draw one of their own.
- A JSON is still read as one (`personImport.js`).

## The player's own rules

"Let the AI know what we want him to remember every time … like specific rules of the game, because not every game is the same, so when we compress, generate events or talk it also takes that into account" (a player, 2026-12-24). `runtime/kept.js`, `AI/keptRequest.js`, `GameUI/keptRules.jsx`. For any game, of a country as of a person: in Settings → AI while a game is open, in "Myself" → Life, and when a person is made.

- **A rule to a line**, in their words, kept in `world.kept.rules`. `callAI` (`AI/main.jsx`) puts them at the end of every request that tells, judges, remembers or shortens (`TELLS`), and of those in which somebody of the story speaks (`SPEAKS`); a new task that writes for the player belongs in one of the two.
- **Records.** Each rule is gone through once: does it only hold, or does it ask for something to be written down? "Keep a list of who knows my real name" becomes a record, begun from what is known that day. After every talk, scene and turn, what happened is put in `world.kept.news`, and the records are gone through by it in the background (`noteKept`), before time moves on again. If that fails, the news wait for the next time.
- **A record may be a secret.** Whoever speaks as somebody of the story is not told it, nor a rule that has not been gone through yet.

## Where a life begins

"In Harry Potter the school year starts on 1 September, so it would be good to be able to set the date … maybe a starting scenario, so it starts the game and the AI knows where we are … allow to use a JSON to import all of that" (a player, 2026-12-25).

- **The day.** Where a scenario has a world to live in, any day from its first known one on (`GameUI/PersonCreator.jsx`). What the scenario says of the time before is that of the last start before it (`starts[].behind`, `worldWithPerson`), and what everybody has read since comes out of the story's public points (`withPublicPast` in `gameplay.js`). The first days include the day itself. Whoever is new and begins long after the Sorting has been sorted (`placeInWorld`). Elsewhere a life begins on the scenario's own day: its map and its countries are of that day.
- **The first scene** (`AI/personOpening.js`). What the player writes of where and how it begins becomes a page of the kind `opening`, which can be stepped into and stops where they would act. The writer is told what the story brings that day by itself, so that two boys who come by flying car are not on the train. Who they are can be written anew until they have acted in it (`hasLived`). For as long as no days have passed they are where it began (`back` is their place).
- **The first answer belongs to the player.** A short opening that already ends with a question or an explicitly unanswered request can stand as written. The model supplies the title and possible replies. A supplied scene needs no extra plot outline. An extra outline once turned a child's wish to take a bell to school into a promise to fetch it the next morning. The ordinary page review now compares the speakers, possessions and choices with the opening. If a generated page takes the decision for the player, the game tries another draft, then a dialogue scene. If neither works, the player can still step into the supplied situation.
- **What the player actually said.** The opening keeps other people's questions separate from the player's reply. Follow-ups use the player's visible lines in order, including actions between asterisks. A promise to lend a tool leaves the player holding it until the handoff. Suggested replies omit actions already performed. The next scene can keep a new answer when the speaker repeats an earlier line with a different gesture.
- **Nobody begins with nothing.** Where the player has not said how it begins, the scenario's author may have, for such a day (`life.openings`), and else the AI finds an ordinary hour. What somebody asks in that scene is answered in it: among the conversations it was "a weird chat at the start". What the player wrote of themselves is not laid before them again; until they have acted it can be changed in "Myself" (`GameUI/lifeRewrite.jsx`).
- **While it is written** (`runtime/lifeProgress.js`, `GameUI/lifeProgress.jsx`): a model on somebody's own computer needs a minute or two, and a player took the empty panels for a broken game. `bringPersonToLife` says which step it is at.
- **As JSON** (`runtime/personImport.js`). Read kindly: words around it, commas too many, lists for texts. `personExample` is what another AI is given; a test reads it back.

## How a life is told in a scenario

`world.lifeGuide` (`runtime/lifeGuide.js`): five passages by the scenario's author, for the pages, the talk, what succeeds, the people and the paper. `callAI` adds each to the requests that do that thing. The rules of the world are the scenario's Simulation Rules, as for a country's game; `life.world` stands in only where there are none. Edited in the scenario editor under Prompts (`GameUI/LifeGuideEditor.jsx`).

## Something to do

If a friend changes what they want after a scene, the game skips that new wish when it checks the same memories again later in the turn. Agreeing to do a job is different from doing it. A visit you arranged can still be ahead of you.

A missed delivery may still matter. The reminder keeps its original date until a later page or exchange explicitly gives it a new one. If the reader cannot connect the new date to those words, it keeps the old date in the history.

At the end of **My days**, review the changes since the start of this round, including belongings and what brought contacts closer or drove them away. Check **Do not forget** for dates. Under **The days ahead**, choose an idea to add it to Actions without touching your draft. **Let time pass** opens the usual preview. If your game does not have a previous snapshot, the comparison is omitted.

With only local models and no request limit, Orbis can prepare three ideas while you read. Otherwise, use **Ask the AI for ideas** when you want them. These are plans for the coming days. The choices on a story page still belong to that scene.

After **Add plan**, choose **Careful** for a safer attempt with a smaller reward or **Bold** for a bigger possible gain and a greater risk of a setback. **Normal** keeps the usual odds. Drafts that go straight from the box to a turn use Normal. Time shows the choice before you go, and Tools → Events / Timeline keeps it with the plan.

The choice moves the existing luck thresholds by twelve percentage points on a contest or test of skill, subject to their usual limits. Practice, ordinary actions, directions in braces and attempts far beyond your ability keep their rules. The referee describes the gain or loss and a possible next step. Payments, relationships and possessions use the ordinary records of the turn.

An entry fee or other named amount you explicitly paid to make an attempt can be spent before you play the decisive moment. A price or prize that depends on success waits for the outcome. On a setback, look for the new opening in the account of what happened.

With only local models configured and request saving off, adding or editing a plan can also show a possible gain and setback. Only the plan goes into this question. A hint is temporary and never determines the outcome. Plans with braces skip the question.

"It would be good to have a first action, like get to the platform 9 3/4 … also for events where we can do something" (a player, 2026-12-24). `AI/personDeeds.js`.

- **In a scene** the writer names three things the player could say or do there (`could` on the page): in the first scene, where the scenario's story is theirs to act in, where time was stopped, and after every turn of a scene.
- **A scene ends** when it is settled, or when the player says so (`withSceneClosed`), which leads them on to their actions. Once nobody is with them any more (`alone`, asked of every turn) it is offered in so many words.
- **For the days** the scenario's author can offer plans (`life.todo`, selected by `todoAt`). On request, `suggestDeeds({ analysis: true })` reads the player's recent events, skills, circumstances, commitments and queued plans. When a goal is set, the first topic asks how to work toward it. Each situation offers two or three alternatives. Selecting one fills an editable draft. The round recap uses the current location and recent visible events. It can follow up on work toward the goal if it happened that round. Editing a goal clears older suggestions. Advice distinguishes the next occurrence of a weekly meeting from separate appointments, even with the same person. When a suggestion names an activity, Orbis checks its weekday and date against the game calendar. An appointment already handled by the plan for that day should not come back as a separate missed obligation. Other tasks at the meeting still count.
- **Medium-term goal** in Actions → Plans saves an optional private aim of up to 300 characters. It takes no plan slot. The planner can use it for one unallocated incident on a full advance, after appointments and their preparation. On the first free turn the character can take a small, reversible step, such as staying after training to practise. Orbis prefers free time after an ordinary activity or weekly meeting. The diary records what the character did and how it went. If the writer cannot produce a usable scene, an ordinary event takes its place without starting the waiting period. Three or four other rounds with visible story events must pass before the next goal scene. The wait is the same on reload. Extra events within a round and continuing a scene do not shorten it. A goal gives no automatic achievement, score or permission. Clearing the goal stops future prompts about it. Taking back a response or replaying a shorter turn keeps the current choice.
- **Diary titles.** When a new event repeats a previous heading, Orbis looks for a short line in the new event and uses it as the heading. If there is no suitable line, it adds a number. Past events and their text stay as they were.
- **Starting with no events.** A game created from an older scenario can have an empty object as its event history. The first round saves that as an empty list without changing the scenario. A nonempty object of unknown format still stops the save to protect the record.
- **Editing the queue.** Choose **Edit** next to a plan or an ordinary government order, then **Save** or press Ctrl+Enter. The item keeps its position. **Cancel** or Escape keeps the original. Another draft in the writing box is separate. You cannot edit a movement order, a diplomatic message or an action that the simulation is already processing.
- **Tutorial languages.** Choose the interface language before opening **How to play**. Both the character and government tours use it for button explanations, practice questions and hints. Changing it leaves the language of your story and the names in your game alone.
- **Dates in Actions.** The dates and weekdays next to your plans, meetings and deadlines use your interface language. Names, your own words and the dates saved in the game stay the same.
- **Confidences.** A friend can say they gave their word without naming the person involved. Private developments can continue without a letter, public post or recap. A friend can still share what the people involved agreed to make known. The game checks replies against recorded confidences, but a writer can still paraphrase a secret in a way those checks miss.
- **Finding a button.** In **How to play → Find a tool**, type the name in English or your interface language. On desktop the guide highlights controls in first-round panels. If the control is missing, the guide explains where to find it. Searching for **Step in** leaves the scene untouched. **Return to this round** explains which earlier rounds can be restored without starting a return.
- **Returning to a lesson.** Close the desktop guide and reopen **How to play** in the same game to resume on the same control. If it has gone, the first available step in that panel takes its place. **Start over** takes you to the beginning of the tutorial. After a practice answer you can keep using the keyboard to choose another control.
- **Tutorial invitations.** In the game menu, open **Help**. Under **Offer the tutorial in new games**, turn on **Character games** or **Government games** independently to undo **Don’t ask again**. This affects new games on this device. A resumed game or a copy will not ask. If local storage is blocked the switch works for the current session.
- **Property and permissions.** Open **Myself → Life** to see belongings recorded in your name and access someone granted you. A borrowed item still belongs to its owner. **What changed** uses the same list to show gains and losses. The game keeps these details in its existing notes. Old notes without an explicit owner or recipient stay out of the list.
  When new pages describe a purchase followed by a loan, the reader looks for the original acquisition and records the borrower separately. Putting an item away is insufficient evidence of ownership. The check applies as new pages are read. It does not repair a mistaken entry from an earlier save.
- **Keeping a draft.** The same **Keep my draft** and **Replace draft** choices protect plans, government orders and unsent diplomatic replies. An advisor’s letter can fill an empty box. Sending clears only the version accepted into the queue or conversation, so you can keep typing while it saves. Drafts stay in memory while you switch panels. Each conversation has its own box.
- **Before time passes.** The Timeline shows saved plans and labels a draft that will go with them. A full list leaves the draft in Actions. In government games, only queued orders go. Use **Review orders** and **Queue action** to include a draft. Changing the interval updates the dates of scheduled meetings and unplanned deadlines. Overdue matters appear separately. Weekly dates cover the first year of a long skip. A meeting on the calendar may pass without a diary page. **Until something needs me** shows up to four weeks and can stop sooner.
- **Hours.** A day has five parts (`runtime/lifeClock.js`, `person.clock`, only there while a day is lived in parts). "A few hours" goes to the next: the plans of these hours are told up to that moment, nobody comes by with something else, and what the scenario's story brings on that day comes once its evening is over. "Until something needs me" (`passUntil` in `GameUI/time.jsx`) goes on week by week, for a month at most, until the days stop by themselves.
- **Events.** While a skip runs, Events shows progress, elapsed time and Cancel. When governing, choose Show live events to watch new events arrive. Once the skip finishes, My days, The world, Headlines and Long stories show the latest round.
- **How to play.** When your character is ready, choose Start tutorial or Not now. Don’t ask again for character games leaves government tutorials available. You can always open How to play from Tools or Help in the game menu. First round takes you through Myself, Actions, Time, Events and Talk with a worked example. On desktop, follow the gold outline from button to button with the arrow keys. Pick a control or open All controls to ask about it. Find it lets you practise without sending a reply or starting a round. Try it opens the real panel for play. Escape returns you to your previous screen. Use Find a tool to jump straight to a task. Choose A few hours in Time to follow a single scene.
- **Actions and Talk.** Write a plan and choose Add plan. Check Schedule for weekly meetings and open the conversation from there. Search Talk by name or relationship to find a person again, including older contacts. When trying a suggestion over an existing draft, you can keep the original.
- **Tools → Events / Timeline.** Select a round number to read the actions you gave on that date. The smaller circle between two rounds counts the events during that skip. Select it to read diary pages and world events together in date order. Use the arrows, scroll sideways or press Home or End to move along the timeline. Reading here leaves the latest bookmark and unrevealed events alone. Current events goes back to play.
- **What the timeline keeps.** The actions at round R belong to the skip that lands at R + 1. The game keeps the original personal plans that were played in each saved turn, including directions in braces. Older saves fall back to plans recorded in the diary. A restore point also keeps the links to that skip’s events after it leaves the twelve recent world records.
- **What changed.** Choose a small circle with both ends recorded. Compare plans, appointments, weekly meetings, goals, your sheet, conversations, diary and events across that interval. A government also sees queued orders, projects, map changes, units and report counts. A dash means the item is absent on that side. Reveal the remaining events for the full comparison. The viewer counts messages without quoting them and leaves hidden results and private notes out.
- **Return to this round.** Choose an earlier numbered round with a complete restore point. Read from **Now** to **After return**. A plan that appears only on the left will be lost. A meeting that appears only on the right will come back. **Cancel** keeps the present. **Confirm return** restores the whole game to just before time advanced, including private records, and discards the later rounds. If anything changed while you were reading, check the comparison again. Even editing a single message without changing the message count cancels the previous confirmation.
- **Trying another choice.** In Tools → Events / Timeline, pick an earlier round with a full save. Choose **Play from here in a copy**. Compare the original with the copy, give the copy a name and choose **Create and play**. It opens just before you advanced time in that round. You can change the plan or orders and advance again. The original keeps its later rounds. Open either game from Games to compare the outcomes. Each has its own history, chats and reading progress. Save drafts before you switch games. A turn set aside in the original stays there.
- **Keeping a backup.** Export your game from Games, then use Import Game to open a separate copy. Each copy keeps its own saved rounds. Returning in one leaves the others alone. If Orbis can’t read the history, choose Retry or Cancel to keep the backup complete. Export without history saves the current game only. You can still play new turns in that copy.
- **Saving a round.** Before publishing a turn, Orbis saves the game, world (including the person, stats, goals and memories), events, actions, chats, advisor conversation, colours, flags and intelligence records. If it cannot save the round, time stays put. Each point occupies its own file or browser storage entry, so storage grows as you play. Returning checks the campaign, round and restore point ID, then restores the game and shortens its history in the same desktop recovery journal or browser transaction.
- **My days.** The Events header shows your page number and progress. **Step in** opens your character’s response. Write your own words or action, or choose a suggestion and edit it. **Simulate another event** lets the storyteller continue. You can suggest something happening around you or leave the box empty.
- **Changing a choice.** Back and Next page only move between existing pages. At a playable earlier page in the current round, choose **Step in** or **Simulate another event**. Confirm **Replace later events** to keep everything through this page and replace what follows, including its effects. **Keep current events** cancels. Orbis waits for a usable answer before changing the save. On a day from a time skip, replacing later events also ends the round at that moment. Earlier rounds and pages without a usable restore point are for reading.
- **Finishing an event.** On the last page, **What do you do next?** closes the scene and opens Actions so you can write plans. Time passes only when you choose. Any undecided outcome is settled then.
- **Starting day and missed decisions.** Continuing an opening before time moves keeps that day’s appointments. A later stopping point preserves earlier decisions on the same day. If an old game missed a personal decision, the character sheet offers Confirm result when dialogue and narration on a saved page agree on one allowed value. Confirmation updates the sheet and its tags without replaying the day.
- **Private names.** A public page or mixed audience uses the name the player goes by. Hidden instructions, narration and a bystander’s guess do not count as the player telling others their real name. Existing diary text stays as written.
- **What can still go either way** (`entry.hangs`). The referee says of each plan of a few days whether it is decided in one moment by what they do in it (`turns`: a race, a match, an exam, a trial). The first of them is not told to its end: its page stops there with how it stands, the days stand still on it, nothing follows from it yet, and `hangs` keeps how it would end by itself. In the scene every line of the player's moves how it stands (`stand`), and it is decided within four (`HANGS_MOST`). Left alone it ends when time goes on: as it would have, or, where they acted and then let it go, as `buildEndRequest` judges (`withHangsSettled`). How the last pages ended is told to whoever writes the next ones (`endedTold`).
- **The great moments of others** (`AI/personJoins.js`). Where the scenario's story comes to somebody the player's person does not dislike, in a point they could act in, it is asked by which of their own pages and plans they would be there: first the line that speaks of that place or matter, then whether they are with them. Then the point is theirs (`near: "mine"`), and the days stop at it. A plan that is only to be at something the story brings is that page and no second one (`is_at`, `plan.at`).
- **Stepping into an earlier page** goes back to it (`stepsBack`): with the first thing done there the days end with that page, by `goBackTo`.
- **Between two people.** `feels` comes back to `base` with time, and `base` moves to where they have been (`settled`).
- **Whom they meet.** The one who answers may give their name there (`reply.name`): the page calls them by it from then on, and they are one of the people the player knows (`introducedIn`, `withSceneBeat`); one of the scenario's own is met as who they are.
- **Somebody answers.** Where the player says something to somebody, the scene asks first whom they spoke to and then for that one's words (`spoken_to`, `reply`), apart from what else happens; on a page that was told and not played, who is there is asked too (`there`). `hurt` is what the lines did to their body (`HURTS`).
- **Taking it back** (`runtime/lifeBack.js`). Three sizes. *A line in a scene, or an added event* (`gp.takeBack`): `world.lifeBack` keeps, for each of them until time passes, what it changed as it was before (only the people, pages and values that changed; who understood a secret by it a little later is added with `alsoBack`), the story's state and the player's records. Taking one back takes back those after it. A scene from before this was kept has only its lines cut. *A page of the last days* (`gp.goBackTo`, through `interveneAfterEvent`): the turn's journal keeps what these days brought (`turn.lifeDays`), the world goes back to before them and has them again up to that page (`cutDays`), and time stands still there (`person.stopped`); what was played on the pages that stay counts as it did. *The whole turn*: Undo in the Timeline, as in every game; the plans are back in their list. None of them asks the model.
- **One more event** (`AI/personNext.js`, `gp.tellNext`). A page that begins where another one ends, of kind `next`. A part of the scenario's story that was still open is settled first, so that what it decided has its consequences there. Those who can be near are given: whoever is in that point, and those who share a line of the sheet that puts people together (`lifeWorld.js` `peersOf`), less those the story has somewhere else (`busyOn`).
- **What is unusual about them** (`runtime/lifeOdd.js`, `person.odd`). Asked once for each place and kind of life, twice before it is believed: how nearly everybody else came to be there, and how they did. Told to whoever writes for two months.
- **Where time passes.** From the Timeline (`time.jsx` `TimelineSkipPanel`, with `person`), as a government's does: the hour it is and the plans (`lifeTime.jsx`), "Until something needs me", the lengths, one of the player's own. Actions has one button that goes there (`LET_TIME_PASS`). A plan still in its box is kept in `planDraft.js`, shown in the Timeline, and becomes a plan when time passes.
- **A word between braces** came true, whatever it was: "{stop the simulation when I arrive at Hogwarts}" was told as something that had come about, and the days went on through the feast and the Sorting. Now it is asked first what kind of word it is: something that is so, how it is to be told, or that time is to stop (`buildNotesRequest`). Where it stops, the referee and the writer end in that moment, what the story brings on that day waits, and the next days begin there (`person.stopped`).
