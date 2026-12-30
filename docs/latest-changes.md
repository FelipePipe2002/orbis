# What changed lately in a person's life

From 24 to 25 December 2026: what the model is told, how long it may take, and how the pages are made. For whoever goes on with the story ([TODO.md](../TODO.md), section A). The design as a whole is in [playing-a-person.md](playing-a-person.md).

Everything was tried with `Qwen3.6-35B-A3B` on an RTX 3060, in Local AI Studio.

## Checking a story after it is written

The writer gets the visitor's outward action and a concrete correction when a draft fails. The reader rechecks all eligible drafts under the same rules before a fallback. Only style can relax. A different character, location, date, private motive or decision still disqualifies a page.

The archived student run originally used 46 prose calls for 14 pages in 230.7 seconds. Replaying the saved drafts rejected two entire sets that chose for the player. A replay cannot request the corrected drafts. In the other archived sample the reader found all nine pages after 25 calls with 136.2 seconds of recorded call time, compared with 26 and 142.7 seconds originally.

A fresh 35B advance on a copy of the December 25 checkpoint reached May 23. It saved and reloaded 15 entries. The 12 page-writing jobs used 36 drafts in 214.5 seconds, including 100.4 seconds on 24 retries. The full advance took 508.4 seconds before background work and 587.8 seconds through idle. The old trace stopped on February 8, so this is not a matched speed comparison. Three independent footballer cases took two drafts each and 23.6 seconds together through selection, with a visit, a letter and an already chosen signing.

That advance exposed a legacy ending whose dialogue contradicted the expected result. On a fresh replay of the checkpoint, the free-form record kept the changed ending. A second copy with explicit evidence for the usual result established it on the page before confirming it. Separate live scenes checked an animal courier, a speaking human, a bedside visit, inference, signed notes and exertion. Replaying failed handoffs and recovery drafts caught pronouns and indirect descriptions that a single successful run missed.

## Transfers, meetings and project sites

Replaying two local models on a workshop gift, loan and return kept the original date when asked the following month. One model needed another draft and still placed a returned compass nearby. A conversation agreeing to a Friday meeting left one weekly entry after a move. A declined invitation left none.

In the two archived 90-day government games, rechecking the linked project against the approved site caught a conflicting audit before it could move the landing. Applying the recorded consequences to copies of both worlds kept the project and the map in the approved region. Hearings elsewhere, several approved sites and documented moves have separate tests.

## In short

| | Before | Now |
|---|---|---|
| How the days are told | page by page, asked for one by one | as one chain: plot, editor, plot again, then page after page |
| What stands before each page | the titles of the last days, and how the latest ended | the last six pages whole, those of these days, what is still open, who everybody is |
| Tries for a page | 1 | 3, the best is kept |
| Tries for an answer in a talk | 1 | 3, the best is kept |
| Tries for a scene | 1 | 2, the better one is kept |
| Four or five days of a life | 70 to 180 seconds | 280 to 300 seconds |
| An answer in a talk | 5 to 15 seconds | 16 to 17 seconds |

The tries and the editor are only for **a model on the player's own computer** (`isAnsweredLocally` in `gameplay.js`). An AI that is paid for by the request is asked as often as before.

## More context

**The size of the model's window was never the limit.** It was measured with 131,072 tokens, and a request of a person's turn takes 2,000 to 5,000. What was missing had been cut away by us. So the window was not made larger; more of the life is put into it.

| What | Before | Now | Where | Commit |
|---|---|---|---|---|
| Pages kept in the diary | 150 | 4,000 | `DIARY_MOST`, `runtime/person.js` | `0401c2b` |
| What people remember | 6 things, then lost | 6 fresh, 24 older, 4 they never forget | `MEMORY_MOST`, `OLDER_MOST`, `LASTING_MOST` | `0401c2b` |
| Older days | the last eight titles | chapters with the pages that mattered | `personMemory.js` | `0401c2b` |
| An old page brought back | its first 300 letters | the whole page, up to 900 | `PAGE_READ` | `b4f5cfc` |
| Pages that come with a talk | the last 2 with them | the last 3 with them, and 3 older ones found by meaning | `PAGES_LATELY`, `pagesAbout` | `0401c2b`, `b4f5cfc` |
| People one can know | 12 | 16 | `PEOPLE_MOST` | `e9d92dd` |
| "Who you are", in the player's words | 1,200 letters, 500 of them read | 4,000 | `ABOUT_MOST` | `da8b255` |
| Family, past and secrets | none | 24,000 letters; each is told what they may know | `LORE_MOST`, `runtime/lore.js` | `da8b255` |
| The days before, given to the plot and each page | titles | the last 6 pages, up to 1,400 letters each | `there.before`, `gameplay.js` | `f5b8449` |
| What is still open | none | up to 8, each with its day, how it stands and what comes of it if nothing is done | `runtime/threads.js` | after `a8aa782` |
| Who somebody is | a manner, 130 letters | a portrait, up to 400, and how they talk | `personPortrait.js` | `26df28e` |
| A talk | everything in one text | turn by turn, as it was said | `buildSaidRequest`, `personTalk.js` | `26df28e` |
| Pages a plan is about, for the referee | none | given whole | `pagesTouched` | `84e2b13` |

**How much is sent now,** measured on Eli's save of 19 October (89 pages, 14 people):

| Request | Letters | Tokens, about |
|---|---|---|
| The plot of the next days | 14,000 | 3,300 |
| The editor | 9,000 | 2,100 |
| The first page | 15,700 | 3,700 |
| The eighth page | 16,600 | 3,900 |
| What the pages leave | 8,100 | 1,900 |
| An answer in a talk | 10,400 | 2,500 |

There is much room left in the window. More is not better by itself, though: with long notes the model copies the notes out. What goes in has to be what this page needs.

## More time

The player said on 25 December: "i could even wait 5 minutes if that improves the qualities of the events, characters, talks". `src/Game/AI/personBest.js`, commit `2436e7a`.

**What it is spent on**
1. **An editor reads the plot** before a page is written, and the plot is thought up again with his notes. About 30 to 40 seconds.
2. **Every page is told three times.** Some 4 seconds for each try.
3. **Marks,** given twice with the tries in turned order, since what comes first gets better ones. Some 4 seconds for each page.
4. **Code has its say:** against ornament and copied notes, for talk (`plainness`, `copied`).

**What it takes**

| Played | Seconds | |
|---|---|---|
| Tomás, before | 71, 76, 90, 103 | |
| Eli, before | 98, 125, 148, 180 | |
| Eli, five days, editor and 2 tries | 222 | flowery: marks alone like ornament |
| Eli, five days, editor and 3 tries | 301 | |
| Tomás, five days, with a week of his own | 302 | 25 of them behind the pages, 20 for the week, which holds for a month |
| Eli, four days, with what is open (8 pages) | 292 | 19 of them behind the pages |
| Tomás, four days, with what is open | 398 | about 220 until the pages can be read |
| Tomás, four days, before that | 282 | about 150 until the pages can be read; the rest is the country's turn, behind them |

After Eli's 301 seconds the marks were changed to be given once for all three tries instead of after each.

**Pages are written one at a time** with a local model. Three in one answer took 38 seconds for six pages, one at a time 27, and the third of three was the thinnest. An AI that is paid for still writes three at once (`PAGES_AT_ONCE`).

**There is no time left over.** Whatever is added has to save elsewhere, or run behind the pages (the table in [TODO.md](../TODO.md)).

**What is open** is gone through after the days (some 27 seconds, once their pages can be read) and before the next ones where something was said or played in between.

**An ordinary week** (`runtime/week.js`) is thought up once in four weeks. Its hours take the place of free pages, so that the days take no longer for them.

**Who might come to the player** (`AI/personInitiative.js`) is thought up behind the pages too, some 27 seconds. The first days of an older save take that long more.

**What is so** (`AI/personFacts.js`) is gone through behind the pages, some 12 seconds. Four full days of Eli, nine pages, took 347 seconds with all of it, of which some 75 ran behind the pages.

## How it writes

| Task | Temperature | |
|---|---|---|
| Plot (`personIdeas`) | 0.9 | |
| Pages (`personPages`) | 0.8 | without one of our own, a page said the same sentence forty times |
| Editor (`personEditor`) | 0.5 | |
| Marks (`personBest`) | 0 | |

They are in `src/Game/AI/sampling.js`.

## Mended on the way

- **"Elliot" on a page is "you",** except where somebody says it, and the verb goes with it: "Eli waits" becomes "you wait" (`toYou`). English only.
- **Pages that failed their check** were taken as they came at the second try, and those told their note over again. Now they have all their tries.
- **What a model thinks aloud** (`<think>`) no longer reaches the page.

## Tried, and not kept

- An editor for finished pages: he struck out what was settled, and gave somebody dynamite.
- An editor with a form ("Weak: … Instead: …"): one sentence, six times.
- "Which of these is best?": it took the answer about the traffic. With marks it finds the good one.
- A novelist's thoughts about somebody before a talk, and sample talks in the prompt: no reliable gain.

## Not looked at yet

- A whole month of an ordinary life.
- The 9B and a hosted model since then.
