# Contributing to Orbis

Thanks for helping. Orbis is a fork of [Open Historia](https://github.com/Open-Historia/open-historia); what you send here goes into Orbis, not into the original.

## Under which licence

There is nothing to sign. What you contribute stays yours and is published under the licence of the project, AGPL-3.0-or-later ([LICENSE](LICENSE)). Send only what is yours to give, and say where anything else came from.

[CLA.md](CLA.md) is the agreement of the original project. It holds only for what you send there.

## Pull requests

- Keep one change per pull request, with a title that says what changed and a body that says why.
- Say where anything in the change came from if it is not your own work: a library, a dataset, a map, an image, a translation, or code produced with substantial help from an AI tool. Name the source and its licence.
- Do not add third-party material under a licence that would apply to the whole Project. Anything under a copyleft licence other than the Project's own needs a discussion first.
- Run `npm test` and `npx eslint .` before you push. A pull request that changes what the app does should say how you checked it.
- A pull request that changes how anything looks (a screen, panel, popup, map style, theme, icon, layout, animation or text on screen) includes images of it in its description: screenshots of the new look, a before and after when the difference is subtle, a short recording or GIF for motion, and each place it looks different (desktop, website, Android, the native app, another theme or language). One without a visual change says so in one line: "No visual change." [AGENTS.md](AGENTS.md) holds coding agents to the same rule.
- A change players will notice carries its update notice: an entry in `src/Game/GameUI/updates/notes.js` (and, for a major update, banners themed for it). See [docs/update-notices.md](docs/update-notices.md). Coding agents follow [AGENTS.md](AGENTS.md).
- Target `main` unless a maintainer has pointed you at another branch.

## Reporting problems

Bugs and feature requests go to the [issue tracker](https://github.com/FelipePipe2002/orbis/issues). For a security problem, use **Report a vulnerability** under the Security tab of the repository, if it is there, rather than a public issue.
