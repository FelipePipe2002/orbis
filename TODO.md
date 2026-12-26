# What to do next

Only what is **not built yet**. What is built is told in [README.md](README.md), [docs/playing-a-person.md](docs/playing-a-person.md) and the commits; the last changes, with their numbers, in [docs/latest-changes.md](docs/latest-changes.md).

**How to use this file**

- Take one task. Each says why it is wanted, what the game does today and where, what we want, how one could do it, and when it is done.
- "How" is a proposal. What the player should feel ("Done when") is what counts.
- When a task lands, take it out of here, and write what was learned into its document. A part that is left stays as a smaller task.
- Every change a player notices needs its update notice ([docs/update-notices.md](docs/update-notices.md)).

**All open tasks**

| | Task | Size |
|---|---|---|
| **A. A life that answers** | *the main work now* | |
| [A2](#a2-facts-that-hold) | Facts that hold | medium |
| [A3](#a3-what-you-do-leaves-something) | What you do leaves something | large |
| [A4](#a4-plans-with-something-at-stake) | Plans with something at stake | medium |
| [A5](#a5-the-week-in-one-look) | The week in one look | small |
| [A6](#a6-people-with-lives-of-their-own) | People with lives of their own | large |
| [A7](#a7-days-that-are-not-alike) | Days that are not alike | medium |
| [A8](#a8-growing-into-somebody) | Growing into somebody | large |
| [A9](#a9-everyday-life-in-between) | Everyday life in between | medium |
| **[B. Lives to play and test](#b-lives-to-play-and-test)** | An ordinary month, the later school years, other models | |
| **[C. Worlds to live in](#c-worlds-to-live-in)** | The world of a life in the Scenario Editor | |
| **[D. Governments](#d-governments)** | Home politics elsewhere, secrets, parties, seats, promises | |
| **[E. War](#e-war)** | Landings, an ally's call, wars of others, occupation, peace terms | |
| **[F. News and Rostra](#f-news-and-rostra)** | More pages in the newspaper, a journalist who remembers, leaks | |
| **[G. Speed](#g-speed-with-a-local-model)** | Home affairs, the history | |
| **[H. The app](#h-the-app)** | The new look, translations, installers, places named twice | |

---

## A. A life that answers

**The aim,** in the player's words (2026-12-25): "focus in continuity, quality, immersion and that is actually funny to play it, like do things and actually felt that can change and do things".

It is for playing a person. It is about how the story works; how things look is [STYLE.md](STYLE.md) and a branch of its own.

### What the played lives showed

Three lives played with the local 35B were read page by page: Eli (seven weeks at Hogwarts, 89 pages), Nell (22 months there) and Tomás (ten days in Buenos Aires).

| What | Seen |
|---|---|
| Nearly everything works | 16 of Eli's 25 plans came off, 1 was refused. Of Nell's 52, 40 came off and 3 were refused |
| Little is different afterwards | A plan leaves a page and a feeling, and hardly anything one can use later |
| Everybody becomes the same | Nell's eight school skills began between 1 and 14, and after 22 months all lie between 36 and 41 |
| The same things come back | Of Eli's 89 pages, the wooden knight stands on 20, ink on 14, quills on 9 |
| People want errands | Hermione and Flitwick want the very same thing, for a Monday that is long over |
| Facts slip | A key is to be back "by Tuesday noon", said on a Tuesday |

### In what order

1. **A2.** Everything else rests on the story remembering rightly. (What is open and comes back, A1, is built: `runtime/threads.js`, [playing-a-person.md](docs/playing-a-person.md).)
2. **A9.** The player asked for it on 25 December: the days between two great things are to be lived, too.
3. **A3, A4 and A5.** Here the player feels it most.
4. **A6 and A7.**
5. **A8.** It asks most of the scenarios.

After each of the five, play a month by hand as Eli and one as Tomás, and hold it against each "Done when". What does not help is taken out again.

### How long a turn may take

The player is content with up to **five minutes**. Five days of Eli took 301 seconds, and four of Tomás 282, of which some 130 ran behind the pages ([what changed lately](docs/latest-changes.md)). So what is new has to be paid for:

| | Seconds |
|---|---|
| A2, facts checked | + 5, most of it by code |
| A3, marks and later consequences | + 10 |
| A4, risk and outcome | + 5 |
| Free pages told twice instead of three times (`TRIES` in `personBest.js`); the player's own plans stay at three | − 40 |
| A9, the week of a life: asked once, and again when it changes | 0 to 10 |
| A5, A6 and A7: asked behind the first pages, while the player reads | 0 |

These are estimates. Measure each when it is built.

### Rules for all of them

- **Prose is asked for in plain words, facts in a form, and in the form of each thing by itself:** first what happened, then what follows from it. One field for a whole list was copied from the turn before, five lines of five.
- **Code counts and remembers, the AI invents.** No lists of forbidden words against the habits of one model: the model may change.
- **Nothing is about Hogwarts.** Houses, points and exams come from the scenario.
- **What others hide, can do or plan is not shown to the player.**
- **An AI that is paid for by the request** (not `isAnsweredLocally`) must not be asked much more often than now.
- **An old save has to load.** What is new on `world.person` goes through `normalizePerson`, and may be missing.

---

### A2. Facts that hold

**Why.** One wrong fact breaks the spell. Seen: "by Tuesday noon" on a Tuesday; "Friday, 19 October" on a Saturday; Julian wants money for a medical bill while his page speaks of debt collectors; Gryffindors sitting in the Ravenclaw common room; Sophie, eight years old and at home in York, standing behind her brother in his tower, though those who write were told that she is far away and only writes.

**Today.** The pages know the days before as text, and `near` (`personContextOf`) says where the player's person lives. What is settled is not written down anywhere by itself. The marks for a page (`personBest.js`, "holds") ask whether it goes against its note or what was before.

**What we want.**
- **One short list of what is settled:** who has what, where things are, who knows what, what somebody is going through. Kept up after the days as the threads are (`withThreadsHeld`), behind the pages.
- **Days and dates are checked by code.** The weekday of a date is worked out; a day named on a page for something to come has to lie after it. What can be put right is put right, else the try is not taken.
- **Who can be where** comes from the scenario, as a sentence on a place ("only for pupils of the House"), and is given to the plot and the editor.
- **Of the three tries of a page, one that breaks the list is not taken.** Nor one in which somebody is there who is known to be somewhere else (`far`, `away`).
- **A match nobody played** (a page that hangs, passed over) is told in the referee's words, in the third person: "you, lacking experience, makes a reckless move". It should be a page like the others.

**How.** The list is given to the plot, the editor, the pages and the marks. Keep it under some 15 lines: the long notes were copied out. An object that changes hands on a page changes it on the list.

**Done when.** A month of Eli read by hand has no more than two broken facts, and no wrong weekday.

---

### A3. What you do leaves something

**Why.** "Actually feel that I can change and do things." Now a plan leaves a page, a feeling a few points up, and a little practice. Two weeks later nothing shows that it was done.

**Today.**
- The referee (`buildPlansRequest`, `personRequest.js`) judges a plan: `went`, `comes`, `talked`.
- `withDaysLived` (`runtime/person.js`) writes money, feelings, practice and memories.
- The scenario's own story can be changed by a deed (`personStory.js`, `personJoins.js`): that part works.

**What we want.**

1. **A mark for every plan.** One or two, of a short list of kinds: something you have, a place you can go, something you can do, what people think of you, somebody's trust, a door that has closed, a new thread. One line under the page: *You have the key to the workshop now.*
2. **"Yours": a list that counts.** What you have, may enter and are known for. The referee and the writers are given it: with the key you get into the workshop, without it you do not. The player sees it under *Myself*.
3. **It comes back later.** For a bold, kind or foolish deed one consequence is thought up at once, kept hidden and told one to four weeks later. It names what it goes back to: *He remembers who held the lamp.*
4. **The world is told differently.** Where a deed touches the scenario's own story, the next points are asked again with it. Check that this also happens for small deeds that add up.

**How.**
- The marks are read from the finished page, in the questions that read what the pages did (`personThreads.js`), and not asked of the referee, who already has much to do.
- Later consequences: a list on the person (`due`, `goes back to`, `what`), at most four waiting. When one is due it goes to `beatsOf` as certain. Before it is told it is asked whether it still fits.
- A lent or sold thing leaves the list. Everything goes back with `lifeBack.js`.

**Done when.** After a month the game can show ten things that are different because of the player, and three pages that go back to something they did weeks before.

---

### A4. Plans with something at stake

**Why.** Where everything works nothing is exciting. The best pages came from trouble: the coffee on the white shirt, Filch with ink in his eye.

**Today.**
- The dice (`luckOf`), the skills (`leanOfGap`, `skills.js`) and the difficulty have a say in how a plan ends.
- What anybody can simply do is done (`simple`, `personSkills.js`), which is right.
- A plan decided in one moment stops there and is played (`turns`, `entry.hangs`).
- The player sees nothing of a risk before time passes.

**What we want.**
- **Before time passes,** a plan that is not simple says in one line what it could bring and what could go wrong. The player picks **careful, normal or bold.** Careful brings less and is safer; bold brings more and fails more often.
- **Failure is a story, not a no.** It costs something real (trust, money, a day, a thing) and opens something: you are caught, and the one who caught you wants a favour.
- **About a third end mixed or badly,** of those that are not simple.
- The writer is told how it ended and what it cost, and does not decide it.

**How.**
- The line of risk is asked when the plan is set down, not when time passes, so that it costs no waiting. It must not give away what somebody hides, nor numbers of others.
- The choice moves the dice in code. The cost of a failure is of the kinds of A3, taken away instead of given.
- The choice is left at *normal* for whoever does not want to choose.

**Done when.** A month has at least three failures one would tell a friend about, and none that only says no.

---

### A5. The week in one look

**Why.** After the last page one should know what has become of it all, and want to do something next.

**Today.** The last page has three things one could do in that very moment (`could`), and there is a button for ideas (`suggestDeeds`, `personDeeds.js`). What changed is spread over *Myself*, *Chat* and the diary.

**What we want.** One page after the days:
- **What changed:** the marks of A3, money, skills that took a step.
- **Who** has come closer or cooled, and by what (`bonds` is there already).
- **What is open,** and until when (`person.threads`; without what happens if nothing is done).
- **Three temptations** made from the player's own threads: one plain, one bold, one funny. A press makes one a plan.

**How.** Everything but the temptations is read from the record, without a request. The temptations are asked behind the pages, while the player reads. New screens are built in the look of [STYLE.md](STYLE.md); it says how.

**Needs.** A3, and the new look: it is a screen of its own.

**Done when.** The player can begin the next days from this page alone, without having to think up something first.

---

### A6. People with lives of their own

**Why.** One comes back to a game for its people. Now most of them wait for the player, and want something fetched.

**Today.**
- `one.wants` is one sentence, held against what was done (`personWants.js`) and replaced when it is met.
- Each has a portrait (`personPortrait.js`), memories, a feeling from 0 to 100, and lives on by the week (`personOthers.js`, `withOwnLives`).
- Seen: two people with the same want; a want with its day long gone; wrong grammar in it ("to admit that he thinks her potion work is hard").

**What we want.**
- **A want of weeks:** what they are after, why, what stands in the way, and the next step. It moves on without the player, for better or worse, and one hears of it. No two want the same; one whose day is over goes.
- **Relations in steps that are earned,** each with a scene of its own: somebody you know, a friend, one who trusts you with a secret, one who stands up for you. Also a rival, a quarrel, and making up. For somebody the player's age as well as for a boss or a parent.
- **They have each other.** Two friends of yours fall out, or get on without you, and you hear it from both sides.
- **What one of them hides or goes through is written down once** and stays so (A2): Julian's bill, or his collectors, not both.

**How.**
- Wants of weeks for the five or six closest only; the others keep a sentence.
- The step of a relation is code: the feeling, what was lived through together and a scene that was played. It goes into the portrait, so that talks sound like it.
- Between two others: one small record for each pair that matters, moved once a week by the same request as their own lives.

**Done when.** For each of the five closest one can say what they are up to and how it changed in a month, and one relation has taken a step with a scene one remembers.

---

### A7. Days that are not alike

**Why.** Quality, and humour. Page after page of a corridor, somebody with a paper and an errand gets dull, however well it is told.

**Today.** `GOES_IN` (`personChain.js`) says what goes into the free hours: a favour, an hour with somebody, two who want different things, something that goes well, a new face. The editor asks for one moment to laugh. Sentences already told are struck out, but not things.

**What we want.**
- **Kinds of days:** an ordinary one, a trip, a party, a prank, a match, an exam, a quarrel, a quiet talk at night. The last ones are remembered, so that two of a kind do not follow each other. A scenario can add its own.
- **One big thing every week or two,** known beforehand and looked forward to on the pages before. The player plays it: three or four turns of a scene, with a real way to lose (`entry.hangs` does this for plans).
- **Things get tired.** What stood on many of the last pages rests for a while, unless a thread or a plan is about it. Counted by code from the pages, in any language and world.
- **Jokes that come back.** The funniest line of a week is kept, and now and then somebody quotes it, twisted. At most three alive.
- **The taste is the player's:** more comedy, mystery, romance, adventure or everyday life. One setting for each life, changed at any time. It goes to the plot and the editor.

**How.** Kinds of days are drawn by code and given to `buildIdeasRequest`. For what is tired: nouns that stand on more than a third of the last twenty pages, given as "let these rest". Romance only between adults, and told with a closed door.

**Done when.** No thing stands on more than a third of the pages of a week, two jokes last a month, and with the taste set to comedy one laughs more than with mystery.

---

### A8. Growing into somebody

**Why.** Charms from 30 to 31.5 in seven weeks is true to life and feels like nothing. After two years all of Nell's skills are nearly the same number, so she is good at nothing in particular.

**Today.** `runtime/skills.js`: values from 0 to 100, talent, daily practice, a curve that flattens. In a school every subject is practised "now and then" (`schoolWork`, `lifeWorld.js`), so all of them grow alike.

**What we want.**
- **Steps one feels.** At certain points a skill gives something with a name, thought up for that person: *You can mend a charm that somebody else has broken.* It goes on the list "Yours" (A3) and the referee honours it.
- **You become what you do.** What the player practises, chooses and is taught well grows clearly faster; what is let lie stands still.
- **Something to win.** A scenario may name its own standings, which code counts: House points and exams, a league, a rank at work, the followers of a band. They are won and lost on pages, and others compete for them.

**How.** The curve stays; what changes is how much a lesson alone is worth, and that steps are taken at fixed values (say 20, 35, 50, 65, 80). Standings are a small block in the scenario's `life` (name, who competes, what counts, when it is decided) next to `sheet` and `gauges`. The wizarding scenario is not in the repository: test the block with an invented one, too.

**Needs.** A3.

**Done when.** Two pupils played differently for two months are visibly different people, and one standing was won or lost by something the player did.

---

### A9. Everyday life in between

**Why.** In the player's words (2026-12-25): "add every day life events, to fill in the middle, because I sent an action but I want in the middle while we simulate add events, for example in the Harry Potter one a class of DADA, or a game of chess with Ron, or an event with a friend, etc. not just these ones, but while focusing on what the player wants and the lore develops, fill in the gaps to make it more immersive".

What one does all day is what makes a place real. A plan is the point of a week, but a week has lessons, meals, shifts, a bus, a game somebody always loses.

**Today.**
- `layDays` (`personChain.js`) lays plans, visits, news and the scenario's story on their days and fills up with free events (`eventsFor`: 5 for one day, 8 for ten). What goes into those is drawn from `GOES_IN`: a favour, two who want different things, something that goes wrong. None of it says what an ordinary Tuesday there looks like.
- A scenario may bring everyday scenes (`life.scenes`; `scenesFor`, `lifeWorld.js`): lessons, the library, a match. **One** comes in a stretch of up to twelve days, and only where an author has written them. Tomás in Buenos Aires has none, and a school week can pass without a lesson.

**What we want.**
- **The week of this life,** known to the game: what they do on which days and at what hour, with whom, where. For a pupil the timetable; for somebody in a workshop opening hours, regulars and the bus; for a mother of three the mornings. Thought up once for each life from what it is, and again when it changes (a new job, holidays, the next school year). A scenario's own scenes and lessons come first.
- **Habits with people:** chess with Ron on Thursdays, the coffee with Vera before her shift. They come from what was done together twice or from what the player says, and they go on by themselves until somebody lets them drop.
- **About a third of the pages of a week are of this kind,** laid between the great ones. They are full scenes and not lists: a lesson in which something happens to somebody.
- **They serve the story.** An everyday page is where a thread moves on in passing, where two people get to know each other, where the hidden story leaves a trace: what one hears in a lesson matters a week later. What the player set out to do stays the longest page and comes first.
- **They differ.** The same lesson has another matter each time, and grows: who could not lift a feather in September does so in October. What was there lately rests (A7).
- **One can step in** as on any page, and what one is good at or practises counts (A8).

**How.**
- A record `person.week`: some eight to twelve entries (`what`, `with`, `where`, `days`, `hour`), asked in plain words and read afterwards, like all of it. The people in it are ones the player knows or the scenario has; dead or absent ones are left out by code.
- `layDays` draws from it by weekday and hour for its free events, those that came longest ago first, and mixes one line of `GOES_IN` into it: the *where* from the week, the *what happens* from there. That is the smallest change that would already be felt.
- With a scenario: more than one of `scenesFor` in a week, and the lessons of the timetable by year.
- Holidays, Sundays, illness and a stay elsewhere change the week. Mind `termAt` and `person.place`.
- More pages cost more time: some 15 seconds each. Better every third free page is an everyday one than three more pages.

**Done when.** After a week of Eli one can say which lessons he had and what happened in one of them, and he has played, eaten or walked with a friend without having ordered it. After a week of Tomás one knows how a day in the workshop goes. And neither has pushed the player's own plans to the side.

---

## B. Lives to play and test

Played by hand with the local model, on copies of saves, never on the player's own.

- **A whole month of an ordinary life.** So far ten days of Tomás. Does it stay interesting without magic, and ordinary without getting dull?
- **The school years three to seven.** Nell has come to June 1993. What to look at: does the hidden story hold, how long does a turn get, do people grow older.
- **Lives nobody has tried:** an old person, a child of eight, a poor one, a famous one, somebody in 1200, and one in Spanish throughout. (Verbs after "you" and the count of ornaments in `personBest.js` know only English.)
- **With the 9B and a hosted model** since pages are told several times: the 9B may be the better choice for whoever does not want to wait.

## C. Worlds to live in

- **The world of a life in the Scenario Editor.** A scenario can have a cast one can live as, a hidden story with its days, places, school years, letters and a guide to its tone (`runtime/lifeWorld.js`, [docs/playing-a-person.md](docs/playing-a-person.md)). Only the guide can be edited in the app (`LifeGuideEditor.jsx`); all else is a script written by hand. Wanted: the cast first (name, who they are, what they want, their skills), then the story's points with day, place and what they need, then the rest. *Done when* somebody who does not program can make a small world with five people and three points of a story.
- **A second world made with it,** to see what only fits a school of magic: a ship, a court, a newsroom.

## D. Governments

A government gets less testing than a person for now. What the threads of a life and A3 bring is worth having there as well: open matters with a day, and orders whose consequences come back later.

- **What was promised, broken or used.** Promises of a campaign, a trade deal broken, a secret used against somebody. Today the player writes it in an order or a chat, and the AI judges; no code keeps it, so it is forgotten. A record like the threads of a life would do for all three.
- **Home politics for other countries.** Partners, streets and armies are the player's country's alone (`runtime/homePolitics.js`); others change governments only by the news. Begin with the neighbours and the great powers.
- **Governments that remember each other,** and not only the player (`runtime/courts.js` keeps `memory` of what the player did).
- **What a new leader does with old grudges.** New leaders come with aims of their own (`leadersRequest.js`), and the country's memory stays as it was. An election could soften it, a coup turn it round.
- **All found secrets in one place,** across all countries. Today each stands with its own country (`governmentMind.jsx`).
- **The player's own secrets found out by others,** by the same rules as theirs (`PLAN_KINDS`, `FOUND_BY` in `courts.js`).
- **Aims, memories and secrets of governments with a hosted model** as well, which writes a turn in one answer. Today only with a local one.
- **Parties of more countries in the 2026 scenario.** Argentina, the United States, the United Kingdom, Germany and Spain have theirs (`scripts/presets/modern-day-2026.data.mjs`). Next: France, Italy, Brazil, India, Japan, Mexico, Canada, Poland.
- **Seats that change hands:** the ten elected members of the Security Council, a union's presidency, the G20's chair. They stay as the scenario set them.

## E. War

- **Landings from the sea.** Written ("land troops from the sea", `localWar.js`), never tested with a local model.
- **An ally calls the player.** Allies come to each other's aid (`runtime/alliances.js`; tested with NATO and Croatia). Not tested: the player is asked to come, and what it costs to say no.
- **Wars between others, begun by them,** with a local model. A government's secret plan can end in a border crisis and not in an attack: `PLAN_KINDS` would need a kind that becomes a front order (`border: A / B`, which the engine knows already).
- **Partisans and refugees** as events of their own in occupied regions. Today holding them costs money and security (`runtime/occupation.js`).
- **How a war is fought and what the world thinks of it:** cities bombed, prisoners, a truce kept, and reputation moved by it.
- **Peace terms in an order.** The player can offer "each keeps what it holds" and "the old borders" (`TALKS` in `localWar.js`). Reparations can be asked of them, but not by them. Missing: reparations and a region handed over, in the player's own words.

## F. News and Rostra

- **More pages in the newspaper** (`runtime/newspaper.js`, `GameUI/newspaper.jsx`): letters from readers, a page for a war, how papers of other countries tell the same event. For a person: the paper of their town.
- **A journalist who remembers.** Follows what the player promised and brings it up weeks later. Rests on the record of promises (D).
- **Hidden matters that leak** on Rostra before the government itself learns of them.

## G. Speed with a local model

- **The home affairs of a turn** (`submit_home_affairs`, `localHomeAffairs.js`) read 39,000 characters when last measured, most of it the form written out. A shorter outline would save some seconds of each turn of a government.
- **Fold the history behind the turn.** `tellLocalHistory` (`gameplay.js`) runs before the turn is shown. It could run once the player is reading.
- **A person's turn** is at its five minutes (section A). Look for what could be asked at the same time, or behind the pages.

## H. The app

- **The new look.** [STYLE.md](STYLE.md) and `docs/style/` say how Orbis looks. No screen has it yet. In work on a branch of its own: whole screens, one after the other, never half of one.
- **Translations.** 22 languages, each about a thousand of 16,156 strings behind English (`public/lang/`): mostly the screens of a person, results, decisions and the minds of governments.
- **Orbis as an app to install.** The installers and the Android app have not been built or tried since the name changed.
- **Places named twice.** A road in Santa Fe, Argentina, was drawn in New Mexico. For units the country that orders decides (`prefer` in `gameplay.js`); check that it holds for roads and works, too.
- **Looking things up.** If the local server passed `tools` through, a local model could look up facts as hosted ones do. That change belongs in the server.

## Set aside

Decided against for now, so that nobody takes them up by mistake.

- The built-in 2016 scenario ("Modern Day"): it has no alliances and no relations, and stays so. The 2026 one is the one that is cared for.
- The sign for money: "$" in every country is fine.
