# How Orbis looks

This is the authority for the look of Orbis. The app does not follow it yet: most screens still have the look of Open Historia, where it comes from. Whoever builds a new screen builds it like this, and whoever touches an old one may move it over ([how](#moving-a-screen-over)).

It grew out of the interface of *Living Chronicle*, a sister project by the same author, and was made over for a game that is played on a map.

![A screen of the game in this look: the map in the middle, a page of a person's days on the left, the person on the right](docs/images/style-screen.jpg)

**See it live:** open [`docs/style/specimen.html`](docs/style/specimen.html) in a browser. **Take it from there:** [`docs/style/orbis.css`](docs/style/orbis.css) has every colour, size and part named here. Where this text and the sample disagree, tell somebody: one of them is wrong.

**In one sentence:** a mapmaker's desk at night. Charcoal plates with fine brass lines, warm paper where there is something to read or to write, a book's typefaces, and the map lying in the middle of it all.

---

## The five things that make it Orbis

Get these right and a screen belongs. Get one wrong and it looks like any dark theme with gold on it.

1. **The dark is charcoal with a breath of green, never brown and never blue.** The cool ground is what makes the brass look like metal. On brown it becomes a tavern.
2. **Paper means words.** What is read at length and what the player writes lies on paper. Nothing else does. A screen has one sheet that matters, and it is the brightest thing on it.
3. **Brass is line, not surface.** Edges, icons, headings, the chosen tab. The one exception is the great button of a region.
4. **Lines are cut, not drawn.** A main panel has a second, finer frame inside its edge, with a small mark in each corner, like an engraved plate.
5. **Time is the edge of a map.** The black and brass scale along the border of an old map shows how long will pass, how far a turn has come, on which page one is. It is ours alone, so it stands for time and for nothing else.

---

## Colour

Colours are written in one place, `:root` of `orbis.css`, and used by name. A hex value anywhere else is a mistake.

| Name | Value | For |
|---|---|---|
| `--orb-ground` | `#090d0d` | Behind everything, where there is no map |
| `--orb-panel` | `#101615` | Panels |
| `--orb-raised`, `--orb-hover` | `#151b1a`, `#1b211f` | The chosen row or tab; under the pointer |
| `--orb-sunken`, `--orb-field` | `#0d1212`, `#151a19` | What others say; fields |
| `--orb-brass-deep` | `#7c5b28` | Quiet edges |
| `--orb-brass` | `#a57836` | The line under the chosen tab |
| `--orb-brass-lit` | `#c49a55` | Icons, small headings, quiet buttons |
| `--orb-brass-bright` | `#e0bd78` | Headings, focus |
| `--orb-paper`, `--orb-paper-edge` | `#e4d2ae`, `#876737` | Paper |
| `--orb-text`, `--orb-muted` | `#d8c49d`, `#98896d` | Words on dark |
| `--orb-ink`, `--orb-ink-muted` | `#251c12`, `#5a4c39` | Words on paper |
| `--orb-act` | `#7d5829` | The great button |

**What a thing means** has five colours, each an ink on its own ground: `good` (green), `watch` (amber), `risk` (red), `info` (steel blue), `rare` (verdigris, the green of old copper). They are for tags, standing and warnings, always with a word beside them, never as decoration.

**Rules**

- At least three quarters of what is not map is dark.
- Every surface is one flat colour. There are no gradients in this project, and [a test](src/noGradients.test.js) sees to it. Paper gets its age from a soft inner shadow.
- No purple. No white lines: a line is brass at 42 or 18 percent.
- **Never put meaning into the theme or the theme into meaning.** Country colours, flags, party colours and relations on the map are facts of the game. They keep their own colours, whatever the interface looks like.

**Readable:** words need 4.5 : 1 against what is behind them. All pairs in the table have it (text on a panel 10.7, muted 5.3, ink on paper 11.3). Two traps: `--orb-faint` is for marks and never for words, and muted text from the dark side is too pale on paper, where `--orb-ink-muted` belongs.

---

## Type

Two families, both free (OFL), both served by the game itself, never from another server.

- **Cormorant Garamond** for headings, names, small capitals and large numerals.
- **Libre Baskerville** for everything one reads: pages, rows, buttons, fields.

| Role | Size | How |
|---|---|---|
| Title of a page or a person | 23px | Cormorant 600, as written |
| Title of a panel | 17px | Cormorant 600, capitals, slightly opened |
| Small heading in a panel | 13px | Cormorant 600, capitals, wide, with a line running out to the right |
| Pages of a story, writing fields | 16px, line 1.65 | Baskerville, at most 68 characters wide |
| Rows and running text | 14 to 15px | Baskerville |
| Dates, captions, tags | 12px | the smallest there is |

- No sans-serif, no monospace. The debug console may keep its monospace.
- Capitals only for the headings and tags above, never for a sentence or a button.
- Figures that are compared stand in columns: class `orb-figure` (even widths, full height). In running text, old-style figures are fine.
- **22 languages.** The two families cover Latin letters. For Cyrillic, Greek, Arabic, Hebrew, Indic and East Asian scripts the browser takes the next serif in the list, so keep the whole fallback list, never set a height that only fits Latin letters, and drop capitals and letter-spacing where a script has none (Arabic breaks apart with letter-spacing). Test with German for length, Arabic for direction, Hindi for height.

---

## Parts

![The parts: a talk, letting time pass, tags, buttons](docs/images/style-parts.jpg)

Names are classes in `orbis.css`.

**Panel** (`orb-panel`, `orb-head`, `orb-body`). Corners of 4px, an edge of brass at 42 percent, a hard shallow shadow. The head has an icon, the title, and at the right one thing: a close button, a count or a tag. Inside, sections are divided by lines (`orb-section`, `orb-label`). A panel inside a panel is a mistake.

**The engraved frame** (`orb-cut`) is for the one or two main panels of a screen. Small panels, bars, popups and anything under 260px go without: there it is a doily.

**Paper** (`orb-paper`, `orb-prose`). It ends where the text ends; half a sheet of nothing looks broken. Paper never lies on paper.

**A day** (`orb-day`, `orb-date`). A page of a person's life has its date in the margin, the day as a large numeral, as in a journal. An event of a country has no margin: headline, date and place under it, a line, then the text.

**Time** (`orb-scale`). One part for each day, page or phase. Over: bright. Now: pale. To come: dark. With two or three names under it. While a turn is being simulated it fills part by part, with the phase in words beside it.

**Buttons**
- `orb-act`, the great one, filled with bronze: at most one in a region, for what moves the world (*Let time pass*, *Begin this life*). It may carry a small line saying what will happen.
- `orb-button`, with a brass edge: everything else.
- `orb-button is-quiet`, words only: what one seldom needs (*Go back to this moment*).
- `orb-button is-risk`: what cannot be undone.

**Tabs** (`orb-tabs`) are one strip with hard edges and a brass line under the chosen one. No pills. A strip that does not fit wraps; it does not cut words off.

**Rows** (`orb-row`): a letter or picture, a name with one quiet line under it, and one tag at the right. 48px high. The chosen one gets a brass edge, not a filled bar.

**People and countries.** Where there is no picture, the first letter in a square brass frame (`orb-letter`). A flag or a portrait takes the same frame. Never make up a picture.

**Tags** (`orb-tag`) say one or two words. More than three in a row is a sentence, and should be one.

**A talk** (`orb-said`) is a record of what was said, not a messenger: square corners, the other one dark at the left, the player on paper at the right, with names. What somebody *does* is in italics and quieter. The field to write in is paper, because the player writes on it.

**Icons** are thin lines, 16px, stroke 1.5, one brass colour. No emoji in the interface; where the game has them today, they go when the screen is moved over.

**The scrollbar** is thin, brass in a dark channel, and on paper brown on nothing.

---

## The map

The map is the desk everything lies on. It is what sets this look apart from a page in a browser, so it gets room and quiet.

- Panels are solid. No glass, no blur: a panel over the map is a plate laid on it.
- Never cover more than about half of the map on a wide screen. Every panel can be closed, sized and dragged.
- Sea and empty land are muted, so that country colours carry: sea around `#2c4148`.
- Names of countries in Cormorant, pale with a dark edge, spread along the land. Towns small, in Baskerville.
- The player's own mark is a round piece of paper with their letter: the only round thing on the screen.
- What stands on the map (armies, fronts, arrows, weather) keeps its own colours and rules: [docs/game-map.md](docs/game-map.md).

---

## Putting a screen together

```text
┌ Orbis · who I am ┐ ┌ leave ┐                 ┌ ‹ 17 July 2026 › ┐┌──────────────┐
├──────────────────────────┐                                       │ who          │
│ what I do now            │                                       │ or where     │
│ (events, talk, actions)  │              the map                  │ (myself,     │
│ paper inside             │                                       │  my country) │
└──────────────────────────┘                                       │              │
┌ talk ┐┌ do ┐┌ time ┐                                             └──────────────┘
```

1. **What is the one thing done here?** It gets the left panel, the engraved frame, and the paper if there is any.
2. **Who or what is it about?** That is the right panel: who one is, whom one talks with, which country.
3. **What is the next step?** It is at the foot of the left panel, the most likely one at the right.
4. **What can be left out?** Show only what the game really knows. No gauges for the look of it.

Distances are 6, 10, 14 and 20px. Panels lie 10 to 14px apart. It is a dense screen, and only the paper has air.

**Phone.** One thing at a time, full width, with the map behind it or gone. The margin date moves above the title, the corner marks go, text on paper stays at 16px, and whatever is touched is at least 44px high. Check every screen at 375px: nothing may scroll sideways.

![The same page on a phone](docs/images/style-phone.jpg)

**Movement** explains something or is left out. 140ms for a colour, 200ms for a panel. A page may turn; nothing floats, pulses or glows. With *Reduce motion* nothing moves.

**Keyboard.** Whatever can be clicked can be reached, with a clear bright brass outline (dark brass on paper).

---

## Words on the screen

- Plain and short, to the player: *Let time pass*, not *Advance simulation*. A button says what it does, and is called the same everywhere.
- Speak from inside the game: *Nobody waits for you*, not *No pending events*.
- An error says what happened and what to do: *The AI did not answer. Try again, or look under Settings, AI.*
- An empty place invites: *You know nobody here yet. Step into a page and speak to somebody.*
- Sentences with a capital at the beginning only. No exclamation marks.
- Every new string goes into the catalog ([docs/i18n.md](docs/i18n.md)).

---

## Moving a screen over

Do it one screen at a time, each in a pull request of its own with pictures before and after. A screen half in the old look and half in the new is worse than either.

**First, once, for all:**

1. Put the fonts from `docs/style/fonts/` (with their licences) beside the others in `src/assets/fonts/`, and the names and values of `:root` from `orbis.css` into `src/styles.css`.
2. Add *Orbis* to the themes in `src/runtime/uiTheme.js` (background `#0D1212`, surface `#151B1A`, accent `#C49A55`). Much of the interface already takes its colours from the theme, so this alone brings the old screens near. Make it the default once the screens of step 3 are done. The other themes may stay for the old screens until none is left.
3. Build the parts as components in a folder of their own, for example `src/Game/GameUI/orbis/`, each with the classes named here. Screens use the components and not the classes.

**Then, in this order,** since this is what a player looks at most:

| Screen | Files | Becomes |
|---|---|---|
| Frame around the game: name, date, buttons at the bottom | `libraryBar.jsx`, `time.jsx`, `chat.jsx` (toolbar) | Small plates without the engraved frame |
| A person's days | `life.jsx`, `lifeProgress.jsx`, `life.css` | A day on paper, date in the margin, the scale for the pages |
| Events of a country | `time.jsx`, `storylines.jsx` | A list at the left, the chosen event on paper |
| Letting time pass | `time.jsx`, `lifeTime.jsx`, `timeline.css` | The scale and the great button |
| Talks | `lifeChat.jsx`, `chat.jsx` | A record; the writing field is paper |
| Plans and orders | `lifeActions.jsx`, `actions.jsx`, `orderResults.jsx` | The writing field is paper, results are rows with a tag |
| Myself, a country | `lifeDossier.jsx`, `countryPanel.jsx`, `countryDossier.css` | The right panel: identity, then sections |
| Main menu, scenarios, a new game | `libraryBar.jsx`, `PersonCreator.jsx`, `CastPicker.jsx` | Plates on the bare ground, one great button |
| Settings | `settings.jsx` | Sections with lines, tabs at the left |
| Rostra, the social network | `social.jsx`, `rostraProfile.jsx` | Rows; what the player writes is paper |
| Newspaper | `newspaper.jsx`, `newspaper.css` | Stays as it is: it is a printed paper with a look of its own |
| War Room, map editor | `src/Game/Map/…`, `src/Editor/` | Last. Only frame and colours; the tools stay where they are |

**For each screen:**

- Replace, do not repaint. Take the old inline styles out; there are hundreds of `rgba(255,255,255,…)` lines and round corners of 10 to 18px in the code, and each one left over shows.
- Keep what the screen does. Names of `data-` attributes, labels for screen readers and texts are used by tests and translations.
- Update the pictures in the pull request, the notice for players if they would notice it ([docs/update-notices.md](docs/update-notices.md)), and `docs/game-ui.md` where it describes the screen.

---

## Common mistakes

| Looks wrong | Because | Instead |
|---|---|---|
| Everything is beige | Paper used as a background | Dark panel, paper only for the text |
| Everything is gold | Every line and heading bright | Two bright things on a panel: its title and what is chosen |
| A dashboard of cards | Each section got its own panel | One panel, sections with lines |
| Large and empty | 32px of air from habit | 14 to 20px, and let the content set the height |
| A chat app | Round bubbles, no names | Square, named, the player on paper |
| Fantasy inn | Brown grounds, scrolls, torn edges, blackletter | Charcoal, straight edges, a book's typefaces |
| Glass | Blur and see-through panels over the map | Solid plates |
| The scale as an ornament | It looked nice there | Time only |

## Before you say it is done

- [ ] One thing on the screen is clearly the main thing.
- [ ] Paper only where one reads or writes, and one sheet that matters.
- [ ] No colour written outside `:root`; no gradient, no purple, no white line.
- [ ] Two typefaces, nothing under 12px, words at 4.5 : 1.
- [ ] Corners of 3 or 4px. The map mark is the only round thing.
- [ ] At most one great button in a region.
- [ ] Every number shown is one the game really has.
- [ ] Looked at in a wide window, at 375px, in German and in Arabic, and with *Reduce motion*.
- [ ] Reached every control with the keyboard and saw where I was.
- [ ] `node --test src/noGradients.test.js src/runtime/i18nCatalog.test.js` passes.

## For an AI that builds a screen

Give it this file, `docs/style/orbis.css` and a picture of `docs/style/specimen.html`, and say:

```text
Build the screen [what it is for] for Orbis, following STYLE.md exactly.
Use the parts of docs/style/orbis.css; add no colour, font or corner size of your own.
The one thing done on this screen is: [..]. It is about: [who or which country].
The game has this data, and nothing else may be shown: [..].
Paper only for text that is read at length or written by the player.
Do not turn it into a dashboard of cards, a chat app or a fantasy inn.
Show me the result at 1440 and at 375 pixels, and go through "Before you say it is done".
```
