<!-- Open Historia — portions (install, Android app, hub & preset docs) © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). -->
<p align="center"><img src="public/logo.png" alt="" width="96" /></p>
<h1 align="center">Orbis</h1>

<div align="center">
  <strong>An alternate-history game on a real map, told by an AI. Govern a country, or be one person in it.</strong>
  <br />
  Made to be played with a model on your own computer.
</div>

<br />

<div align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue.svg?style=flat-square" alt="License: AGPL-3.0" /></a>
  <img src="https://img.shields.io/badge/based%20on-Open%20Historia%202.5.6-c9973a.svg?style=flat-square" alt="Based on Open Historia 2.5.6" />
  <img src="https://img.shields.io/badge/status-early%20development-orange.svg?style=flat-square" alt="Early development" />
</div>

![Orbis on desktop. Isabel has opened a conversation with Ana beside her contact list. Back to chats sits above the messages.](docs/images/orbis-chat.jpg)

> **Orbis is a fork of [Open Historia](https://github.com/Open-Historia/open-historia) 2.5.6**, an open-source game by Nicholas Krol and its [contributors](https://github.com/Open-Historia/open-historia/graphs/contributors), and has gone its own way since December 2026. It is not an official release of Open Historia, and neither project is affiliated with Pax Historia. Pax Historia™ and its trademarks belong to their owner.

**Contents:** [What it is](#what-it-is) · [What you can do](#what-you-can-do) · [Start playing](#start-playing) · [Around the map](#around-the-map) · [Choose an AI](#choose-an-ai) · [How it works](#how-it-works) · [Find your way in the code](#find-your-way-in-the-code) · [Work on it](#work-on-it) · [Where it stands](#where-it-stands) · [Licence](#license--copyright)

---

## What it is

You choose a scenario, a date and who you are. You write in plain words what you want to do, and let time pass. A language model tells what came of it, and the game writes the results down: borders, treaties, money, wars, elections, who likes you and why.

There are three ways to play:

- **Govern a country.** Give orders, negotiate, fight wars, and live with your parties, your streets and your army.
- **Live as one person.** A baker in Porto or a radio repairman in Rosario, with a job, money, friends and family. The country around you governs itself, and what happens to it reaches your table.
- **Live inside a story.** A scenario can bring its own people and a hidden plot whose days the game keeps. What you do can change it.

Open Historia had the first of these, built for large hosted models. Orbis adds the other two, gives governments a much livelier world, and splits the work of a turn into small questions, so that a model on an ordinary gaming PC can answer them well.

| | |
|---|---|
| ![A talk with your daughter](docs/images/talk.jpg) | ![Governing Uruguay: events as a story, and the opposition, army and streets with their patience](docs/images/government.jpg) |
| **Talk with the people you know.** They have a past, secrets and an opinion of you. | **Govern.** The opposition, the army and the streets want things, and have only so much patience. |

*The two examples above come from games played with a local model in an earlier interface. The stories are fictional, even when they name real countries and offices.*

---

## What you can do

### Live as a person

- **Begin as anybody.** Describe yourself in your own words, with a first scene if you like. The AI fills in work, home, money, skills and the people you know. The form can also be filled from JSON.
- **Plans and days.** Write what you set out to do and let hours, days or a year pass. Your days come as pages of one story: whoever was in one turns up in the next, and promises come back.
- **Step in.** Enter any page of your last days, speak and act, and it can end another way. `*What you put between asterisks*` you really do. Take a line back, go back to an earlier page, or ask for one more event.
- **Talk.** People answer in their own way, remember, refuse, keep or betray secrets, and turn up on the day you agreed on. You see why somebody came closer or cooled.
- **Moments that hang on you.** A match, an exam or a trial stops where it can still go either way, and what you do decides it.
- **Skills from 0 to 100,** with talent, practice and teachers. A beginner who challenges a champion is sent home.
- **People with lives of their own.** They have worries, love affairs and debts that move on without you.
- **The times you live in.** Prices, strikes, wars and elections reach your pay, your shop and your table.
- **Fame.** Post on Rostra, the game's social network, win followers, and be written about.
- **Long memory.** Old months become chapters, and people remember the day you mention, years later.
- **Lore and secrets.** Write a long past, say who knows which secret, live under another name.
- **Your own rules.** "Nobody finds out before 1995", "keep a list of what I owe": the AI holds to them and keeps the records.

### Govern a country

- **Orders with results.** Each order gets an outcome, long projects make progress, and a Results tab says what changed.
- **Home politics.** Partners, opposition, streets and army have demands and patience. Governments fall, and elections are counted.
- **Other governments with aims.** They remember what you did, make secret plans that can be found out, and change leaders.
- **A world that moves without you.** Wars, crises and rivalries take a step in every time skip, and new ones begin.
- **Wars with a local model.** Declared, fought by your orders, joined by allies, and ended by a peace you negotiate. Holding foreign land costs.
- **Institutions that count,** treaties, summits, spies, and planned events that come sooner, later or not at all by what you do.
- **A newspaper** with an opinion of you, rankings of every country, and figures that follow events.
- **Step into any event of your own** and sit at the table yourself.

![The country's newspaper](docs/images/newspaper.jpg)

### Worlds to live in

A scenario may carry a cast to play as, school years, letters, everyday scenes and a hidden story with dates and causes. The format is documented at the top of [`src/runtime/lifeWorld.js`](src/runtime/lifeWorld.js). None ships with Orbis yet: see [Scenarios](#scenarios).

### What came with Open Historia

The interactive world map, the War Room, diplomacy chats, the advisor, espionage, the scenario workshop and vector map editor, the community hub, 22 interface languages, and the desktop, web and Android builds.

---

## Start playing

You need [Git](https://git-scm.com/) and [Node.js](https://nodejs.org/en) 22 LTS or newer (at least 20.19 or 22.12).

```bash
git clone https://github.com/FelipePipe2002/orbis.git
cd orbis
npm install
node scripts/fetch-map-assets.mjs   # the world map, too large for Git; once
npm run build
node server/server.js
```

Open **http://localhost:3000**, [choose your AI](#choose-an-ai) and select **New Game**. Choose a scenario, pick a country or **Live as a person**, then confirm the difficulty and start playing.

Your games live in `server/data` (or the folder in `OH_DATA_DIR`). Back that folder up, and never commit it.

**On Windows**, run `.\tools\local-desktop\create.ps1` once in PowerShell from the project folder to put **Orbis.exe** on your desktop. It uses this folder’s games and watches for local changes, including edits you haven’t committed. It never pulls from Git. After the first build, the launcher stays visible until Orbis opens the last complete version. Orbis then checks the project for updates in the background. It restarts automatically at an idle Games or Scenarios menu before you open a game. Once you’ve played, save first and choose **Restart now** in that menu, or let the update take effect on your next launch.

> The installers, the website and the Android app of Open Historia are made by the original project. **They do not contain what is described here as new.** To play Orbis, build it as above. Playing from other devices, on a server without a screen, or as an app of your own: [docs/install.md](docs/install.md).

### Around the map

Orbis is designed for desktop. Drag a panel by its title to move it or pull its upper-right corner to resize it. A wide panel can show a list and the selected story or conversation side by side.

- **Talk** opens the people you know when you play as a person. **Chat** opens your diplomatic contacts when you govern a country.
- Choose a name to open a conversation. Select **Back to chats** above the messages or press **Esc** to return to the list. On a phone, the first Back gesture returns to the list and the next closes the panel. Unsent replies stay with their conversation while the game is open.
- **Events** lets you read what happened one story at a time. Reports, letters and newspapers tied to a later event wait until you reach it.
- **Timeline** shows the date you’ll reach and the AI request cost before you choose **Let time pass**.

### Scenarios

**Modern Day** is built in. The in-game **Community** tab offers more, from the original project's [Scenario Hub](https://github.com/Open-Historia/Open-historia-scenarios). From this repository you can build:

```bash
# The world of 15 July 2026: alliances, treaties, wars, crises and real figures, put into a scenario that you exported
node scripts/presets/enrich-scenario.mjs <unpacked-scenario-folder> scripts/presets/modern-day-2026.data.mjs <out.json>
```

It works on DarknightK197's *Modern Day 2026* map from the Community tab (CC BY 4.0).

There is no scenario with a world to live in and a hidden story to download yet. The format is written down in [`src/runtime/lifeWorld.js`](src/runtime/lifeWorld.js), with small examples in its test beside it, and making the first one is a fine way to help.

---

## Choose an AI

Set it under **Settings → AI**. What the AI is asked goes to the provider you choose and to no other. Your key stays on your device.

**A model on your own computer** is what Orbis is made and tested with.

| What | Tested with |
|---|---|
| Model | `Qwen3.6-35B-A3B` (best writing) and `Qwen3.5 9B`, both quantized |
| Computer | Windows 11, NVIDIA RTX 3060, 32 GB RAM |
| A talk or a scene | 15 to 30 seconds for each answer |
| Two to five days of a person's life | 3 to 5 minutes |
| A new person | 2 to 4 minutes, by the length of their story |
| A month of a government | 3 to 4 minutes |

The model runs in a server with an OpenAI-style API. We use *Local AI Studio*, a private desktop app of ours that is not published; it is only one of the choices. For another server, such as LM Studio, llama.cpp or Ollama:

1. Add an **OpenAI Compatible** connection with its address, such as `http://localhost:1234/v1`.
2. Under **How the AI answers**, choose **JSON schema**, and put the connection at the top of the list. This matters: a local address with this setting, first in the list, is how the game knows to ask in small questions (`isAnsweredLocally` in `gameplay.js`).
3. In that server, turn the model's thinking off and give it a large context. We suggest 32,000 tokens or more: a government's turn has long prompts.

Only Local AI Studio has been tested so far. If you try another, please report how it went.

**A hosted model** (Gemini, OpenAI, Anthropic, OpenRouter and others) works for governing a country, as in the original. Some of what is new for governments, such as home politics and other governments' secret plans, is asked only of local models today. Living as a person sends the same requests to any provider, but has been played with local models only, and makes ten to twenty requests for each turn.

**Optional:** an embedding model (`qwen3-embedding:0.6b`) helps to recognise a story told twice and to find old memories. Without one, a small model that comes with the game does it.

---

## How it works

Everything runs in the browser. The Node server only keeps files and passes calls on to the AI.

```mermaid
flowchart LR
  P[You] -->|orders, plans, talk| UI[Interface<br/>src/Game/GameUI]
  UI --> E[Turn engine<br/>src/Game/AI/gameplay.js]
  E -->|small questions| M[Language model]
  M -->|words and JSON| E
  E -->|checked and applied| R[Rules and records<br/>src/runtime]
  R --> W[(world.json, game.json<br/>events.json)]
  W --> UI
  W --> Map[Map<br/>src/Game/Map]
```

### The one idea to know

**Code decides, the model tells.** Whatever has to be right is settled by code: dates, money, dice, votes, distances, how much closer two people can come in a day. Whatever has to be alive is written by the model. Then the two are held against each other, and what the model got wrong is left out or asked for again.

So a turn is not one large prompt. It is a chain of small ones, each with one job, in a module of its own that has:

- `build…Request(...)`, which returns the prompt and, where facts are needed, a JSON schema;
- `read…(answer, ...)`, which checks the answer and returns clean data, or nothing;
- a test file beside it, which needs no model.

`gameplay.js` joins them to the game. If one fails, the turn goes on without it.

### A turn of a person

1. **The game lays the days out** (`personChain.js`): plans, visits, news, the scenario's story, and what goes into the free hours.
2. **The plans are judged** (`personRequest.js`): what they depend on, what others answer, how they end. Dice and skills have their say.
3. **What happens is thought up,** one sentence for each event: somebody wants something, *but* …, *and so* ….
4. **The pages are written,** each knowing what came before. With a model on your own computer, an editor first reads what will happen and it is thought up again; then every page is told three times, and the best is kept (`personBest.js`).
5. **What is left is read from the pages:** who came closer and why, who is new, what is still open.
6. **Code writes it down** (`withDaysLived` in `person.js`): pay, bills, feelings, practice, memories.
7. **Once a week the world has its own turn,** behind the pages you are already reading.

A talk is the lines so far and one answer in plain words. What was agreed or felt is read from it in a second, short question.

### A turn of a government with a local model

1. The period's events are shared out and asked for side by side: your orders, news from elsewhere, the next step of the long stories, the forces at home, the other governments.
2. Stories told before are recognised by meaning and left out.
3. Short questions ask what the events changed: treaties, relations, figures, wars, who governs.
4. Your own events are told once more as one story.
5. Code checks and applies it all, and keeps a snapshot so that the turn can be undone.

### What small models taught us

These cost weeks to learn, and hold for any change to a prompt:

- **Show the style, do not describe it.** Fifteen rules against purple prose did nothing. Two finished pages, given as if they had been asked for and answered before, changed everything.
- **Never ask for prose in a form.** In JSON fields the writing goes flat. Ask in plain text first, and read the facts from it in a second question.
- **Keep notes short.** A long note is copied out; one sentence is told.
- **Examples leak.** Names from an example turn up in the game. Take them out again by code.
- **Judge first, tell after,** and never ask the model for sums.
- **Ask about each thing by name.** Asked for a list of what changed, a small model lists nothing.
- **Do not build rails around one model's mistakes.** Find out why it fails. The model will change.

---

## Find your way in the code

React 19 and Vite in front, MapLibre for the map, Express behind, plain JavaScript with tests beside the files.

| Where | What |
|---|---|
| `src/Game/AI/gameplay.js` | The turn engine. Very large: search it by function name |
| `src/Game/AI/person*.js` | Living as a person: birth, days, scenes, talks, memory, story |
| `src/Game/AI/local*.js` | A government's turn in small questions |
| `src/Game/AI/main.jsx`, `providerConfig.js` | Calling the providers |
| `src/runtime/person.js`, `skills.js`, `lore.js`, `fame.js` | A person's record and its rules |
| `src/runtime/lifeWorld.js` | A scenario's people and hidden story |
| `src/runtime/homePolitics.js`, `courts.js`, `leaders.js`, `occupation.js` | Rules for governments |
| `src/runtime/kept.js` | The player's own rules, told with every request that tells or judges |
| `src/Game/GameUI/life*.jsx` | A person's screens |
| `src/Game/GameUI/`, `src/Game/Map/`, `src/Editor/` | The other screens, the map, the map editor |
| `server/` | Saving, importing, the relay to the AI |
| `scripts/presets/` | Scenarios built from code |
| `scripts/playtest.mjs` | Plays a fixed campaign with a real model and scores it |

**Read next:** [Playing a person](docs/playing-a-person.md), with the reason behind each part and what failed before it; [AI system](docs/ai-overview.md); [Architecture](docs/architecture.md); [World state](docs/world-state.md); [In-game UI](docs/game-ui.md). [docs/README.md](docs/README.md) lists all pages.

---

## Work on it

```bash
npm run dev          # the interface with live reload; run node server/server.js beside it
npm test             # about 9,000 tests, no model needed
npx eslint .         # style and mistakes
```

One file at a time is quicker: `node --test src/Game/AI/personChain.test.js`.

**To try a prompt with a real model,** without touching your saves:

```bash
node scripts/playtest.mjs ./my-run --turns 2 --days 30 --endpoint http://localhost:1234/v1 --model <name>
```

A key for that server, if it wants one, goes into the environment as `OH_PLAYTEST_KEY`.

**House rules:**

- **Facts belong to the scenario, not to the app.** No lists of history in the code.
- **Test the reading, play the writing.** Tests show that an answer is read well; only playing shows whether it is any good. Play some days before you call a prompt better.
- **Say why in a comment.** Most oddities in the code are there because something failed. The comment beside them says what.
- **What a player will notice gets an update notice** in `src/Game/GameUI/updates/notes.js`, and its texts go into `public/lang/catalog-en.json` ([guide](docs/update-notices.md)).
- **Follow [STYLE.md](STYLE.md)** and the [sample page](docs/style/specimen.html). Use the [shared interface components](src/Game/GameUI/orbis/) and [player visibility rules](docs/game-ui.md#desktop-layout-and-what-the-player-can-see). Design for desktop first and check each screen at phone width. Avoid gradients and purple.
- **Never commit** `server/data`, keys or saves.

Good first things to take on are in [TODO.md](TODO.md). Coding agents start with [AGENTS.md](AGENTS.md).

---

## Where it stands

It is playable and changes quickly. What to expect:

- **Tested by playing:** ordinary lives of some days, two school years and, with the newest writing, a month in a story scenario, governments over several months, wars on land. A whole year of an ordinary life has not been played yet.
- **The writing varies.** Some pages are very good, some are flat, and now and then a detail contradicts an earlier one.
- **Money** in *Live as a person* is shown in dollars in some countries that have another currency.
- **Landings from the sea** have never been tested with a local model.
- **The newest screens** are in English; other languages fall back to it or to machine translation.
- A scenario's world to live in is written by hand in code. The scenario editor cannot make one yet.

---

## Scenarios Are Released Under CC BY 4.0

The licence below covers the game's code. **Scenarios are different: every scenario made in Open Historia that is posted or shared in any way is released under the [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/) licence (CC BY 4.0).** The same goes for changes suggested to a scenario on the [Scenario Hub](https://github.com/Open-Historia/Open-historia-scenarios).

The game says so on the screens a scenario leaves it from, and writes it into every exported file (`LICENSE.txt` in a `.zip`, a `license` record in the scenario's JSON). It does not cover material that was never the poster's to license, or a detailed map or a music track a scenario only names, each of which keeps the licence on its own post.

## Music

The game's music is by Scott Buckley ([www.scottbuckley.com.au](https://www.scottbuckley.com.au/)): "Passage Of Time", "Clear Skies", "Frankincense and Myrrh", "Discovery", "Honour Among Thieves", "A Kind Of Hope", "Legionnaire (2022 Remaster)" and "Vanguard", all released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The files are in [public/audio](public/audio), re-encoded at a lower bitrate to make the game smaller and otherwise unchanged (all but "A Kind Of Hope", which is the composer's own file), with their credits beside them; that licence, not the game's, covers them.

## Privacy

Games are kept on your device. What you play is sent to the AI provider you chose, or to nobody if the model runs on your computer. No visits are counted. The map download and the Community tab use the servers of Open Historia; its [privacy policy](public/privacy/index.html) says what they keep. The policy page inside the game is still that one.

## Code signing policy

Orbis has no signed builds. The policy of the original project, whose release workflows are still in this repository, is: Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org). Details: [docs/code-signing.md](docs/code-signing.md).

## License & Copyright

Copyright (C) 2026 Open Historia, and the authors of Orbis for the changes made here. The notices at the top of the files name Nicholas Krol, who wrote most of them; they stay, as the licence asks.

Licensed under the GNU Affero General Public License v3.0 or later (AGPL-3.0-or-later): see [LICENSE](LICENSE). In short: you may use, change and share it. If you share a changed version, or let others use one over a network, you give them its source under the same licence and keep the notices.
