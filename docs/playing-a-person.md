# Playing a person (design, not built)

What has to change so that a player can be somebody instead of a country: Carlos Gomez, an electrician in Rosario in 2026, or a first-year at Hogwarts. Written on 2026-12-23 after reading the turn's code and trying the questions on Qwen3.5 9B.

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

1. Code: days pass, pay and rent, who of their people acts (by feeling, want and how long they were silent), which planned events fall in it.
2. Judge the plans (one small request).
3. Beside it: does any of the news reach them (one small request; not on a day without news).
4. Tell the plans' stories, somebody's own act and the news that reached them (one request).
5. In the background: feelings and memories of those who were there; a decision when one is due.

The world does not need its whole turn for a day of a life: it runs when a week or more has gone by since the last, over all the days since. Dates have no hours yet; parts of a day (morning, afternoon, evening, night) come later.

## In what order

1. **Carlos for a week.** The record, creating him from a few words, plans judged and told, money by code, the person's panel, governing screens hidden.
2. **People.** Conversations with them, what they want and remember, acts of their own.
3. **The world reaches him.** News in his life, the home country governed by the AI, the world's turn once a week.
4. **Scenarios with people.** A sheet for persons and ready characters in the Scenario Editor; Hogwarts made with it, its canon as planned events with needs.
5. Parts of the day, then a person who comes to power, or a ruler who loses it and lives on as somebody.
