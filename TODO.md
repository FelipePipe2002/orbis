# Ideas and open work

What could come next, in rough order of value. Move an entry to *Done* when it lands, with its commit.

## Next

- **Events of the future.** A scenario's scripted events have a fixed day and hard rules (`src/Game/AI/scriptedEventResolution.js`). Give each what it needs to be true in plain words ("Quirrell still teaches and the Stone is in the school"); from time to time, and when something that touches it happens, the AI marks it on course, sooner, later, changed or called off, and says why. By its day it happens as it now stands. The player sees only what happens, never the plan. For a world of books (Harry Potter) as for elections and summits of the real one.
- **Playing a person.** A kind of entity beside countries: a person in the world, with a name, a background, a place, people they know, and the statistics the scenario chooses (money, salary, health). Turns of hours or days, events about their life while the world goes on around them, chats with people as with countries. "Hogwarts: Live Another Life" does it today by calling a wizard a country, with 268,000 characters of rules, which no local model can hold. Begin small: Carlos Gomez in the world of 2026, with money, a job and a few people he knows. It needs the events of the future first; leaders that change (`leaders.js`) are there.
- **Not in code:** promises in a campaign, breaking a trade deal, using a secret. The player writes an order or a chat, and the AI judges what comes of it.
- **More pages in the newspaper.** Letters from readers, a page for the war, other countries' papers on the same event.
- **Home politics for other countries.** Partners, streets and armies are the player's country's alone (`runtime/homePolitics.js`); the others change governments only by the news.
- **Parties of more countries in the 2026 scenario.** Argentina, the United States, the United Kingdom, Germany and Spain have theirs.
- **Alliances in the 2016 "Modern Day" scenario.** It still begins with none, and with no relations between countries. `scripts/presets/modern-day-2026.data.mjs` shows the form; the built-in scenario takes it in `server/seed/default/world.json` with a new `builtInRevision`. A game begun before that needs a way to take them over.
- **Seats that change hands.** The ten elected members of the Security Council, a union's rotating presidency and the G20's chair stay as the scenario set them.
- **Wars between other countries, started by them.** A government's secret plan can end in a border crisis; it cannot yet end in an attack. `runtime/courts.js` would need a kind of plan that becomes a front order (`border: A / B`).

## War

- Allies who join a war, and landings from the sea: written, never tested with a local model.
- Partisans and refugees as events of their own in occupied regions (today holding them costs money and security: `runtime/occupation.js`).
- War crimes and how the world sees them: reputation moved by how a war is fought.
- Peace terms typed as an order beyond "each keeps what it holds" and "the old borders": reparations, a region handed over.

## Governments and secrets

- Found secrets in one place, across all countries, in the Intelligence tab.
- Counter-intelligence: the player's own plans found out by others, by the same rules.
- Leaders who die, are voted out or are overthrown, and take their grudges with them or not.
- Governments that act on each other's memory, not only on the player's.
- The same for hosted models, which write a turn in one answer (today: local models only).

## Rostra

- Reply threads, not only quotes. A journalist who follows the player's promises and brings them up later.
- Hidden matters that leak on Rostra before the government learns of them.

## Speed (local models)

- `submit_home_affairs` reads 39,000 characters: most of it is the schema written out. A shorter outline would save some seconds each turn.
- Fold the history in the background once the turn is on the screen, instead of before.
- Measure a turn with `num_ctx` lower: the skip's prompt is half of what it was.

## Smaller things

- Translate the newest screens (Results, decisions, governments' minds) in the 22 shipped languages.
- Roads and other works named after a place that exists twice are put in the wrong one: "Santa Fe" in Argentina was placed in New Mexico.
- A story already told comes back under another headline ("Drafting Commission Opens in Montevideo").
- `tools` passed through by Local AI Studio would let a local model look things up, as hosted ones do.

## Done

- Leaders abroad change with an election, a coup or a resignation, with aims and a view of the player of their own (`leaders.js`, `leadersRequest.js`).
- The world's figures follow its events, one request for all countries (`worldFigures.js`); diplomatic wording for the player's own messages (`diplomaticWording.js`).
- What each country begins with, set in the Scenario Editor by hand, from a spreadsheet or by the AI (`scenarioStartingStats.js`); real figures for 2026.
- A newspaper on request and once a season (`newspaper.js`), and rankings that hold every country (`almanac.js`).
- Consequences at home: forces with patience and demands, partners who leave, governments that fall, elections counted by the voters (`homePolitics.js`).
- The world's long stories take a step in every skip (`localChapters.js`), and a scenario of 2026 with 28 institutions, 31 treaties, 165 relations, 2 wars and 26 crises.
- Faster turns, governments with aims, memories and secrets, neighbours who take a stand on the player's wars, the cost of occupation.
- Wars with a local model (`5e271e3`), order results, decisions and a livelier Rostra (`41468ed`), institutions that count (`d80a8c3`).
